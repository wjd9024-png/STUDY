# 분포 이동 대응 — 얼굴 나이 예측과 train_transform 튜닝

> 2026-12-05 · AI 실습 P1_2: 정면 사진으로만 학습한 모델이 **비정면 사진**에서도 나이를 맞히도록, 증강(`train_transform`)만 고쳐서 CS@10 올리기

---

## 1. 문제 상황

- 공공시설 이용객의 **얼굴 사진 → 나이(실수값) 예측** = **회귀(regression)** 문제 (UTKFace, 112 × 112 RGB)
- 힌트가 핵심
  - `train`: 돈 주고 급히 산 **고품질 정면 얼굴** 사진
  - `val` / `test`: 실제 CCTV 환경 → 카메라 위치가 제각각이라 **기울어지고, 치우치고, 가려진** 얼굴일 가능성
  - 👉 train과 평가 데이터의 **분포 차이(distribution shift)** → 증강으로 train을 "현실처럼" 만들어야 함
- 제약 조건
  - 모델: **TinyViT 5M** (`dist_in22k_ft_in1k`), **Full Fine-Tuning**, 25 epoch
  - 모델·Loss·lr·batch·평가 코드 **고정**, train 데이터는 **전부** 사용 (선택·복제 금지)
  - 바꿀 수 있는 건 **`train_transform`의 변환 종류·범위·확률·순서** 뿐
  - 입력 크기, `ToTensor`, `Normalize`는 변경 금지

| 항목 | 값 |
| --- | --- |
| `label` | `float` 나이 (정답) |
| 출력층 | `nn.Linear(320, 1)` → 예측 나이 1개 |
| Loss | `nn.SmoothL1Loss(beta=5.0)` (고정) |
| Optimizer | `AdamW(lr=1e-4, weight_decay=1e-4)` |

---

## 2. P1_1과 무엇이 다른가

| 구분 | P1_1 (상품 분류) | P1_2 (나이 예측) |
| --- | --- | --- |
| 태스크 | 6클래스 **분류** | 나이 **회귀** |
| 데이터 문제 | 클래스 **불균형** | train ↔ val **분포 차이** |
| 학습 방식 | Linear Probing (head만) | **Full Fine-Tuning** (전체) |
| 고칠 수 있는 것 | 데이터 구성 + 증강 | **증강만** |
| 평가 지표 | macro-F1 | **CS@10** |

👉 같은 "데이터로 해결하기"지만, 이번엔 **개수 문제가 아니라 '모양' 문제**다.

---

## 3. 평가 지표: CS@10 (Cumulative Score)

- 예측 나이와 실제 나이의 차이가 **10세 이하**인 이미지의 비율 (%)
- 반올림 없이 계산, 오차가 **정확히 10세여도 포함**

$$
\mathrm{CS@10} = \frac{|\hat{y} - y| \le 10 \text{ 인 이미지 수}}{\text{전체 이미지 수}} \times 100
$$

```python
def age_metrics(y_true, y_pred):
    error = np.asarray(y_pred) - np.asarray(y_true)
    return {"cs10": float((np.abs(error) <= 10).mean() * 100)}
```

| 지표 | 의미 | 특징 |
| --- | --- | --- |
| MAE | 평균 절대 오차 | 큰 오차 몇 개에 끌려감 |
| **CS@k** | 오차 k 이하 비율 | "허용 범위 안에 든 비율" → 서비스 기준에 직관적 |

---

## 4. Loss: SmoothL1Loss(beta=5.0)

- 오차가 작을 때(|e| < beta)는 **MSE처럼** 부드럽게, 클 때는 **L1처럼** 선형으로
- 나이 라벨의 이상치(잘못 적힌 나이 등)에 MSE보다 **덜 휘둘림**

$$
\text{loss}(e) =
\begin{cases}
0.5\,e^2 / \beta & |e| < \beta \\
|e| - 0.5\,\beta & \text{otherwise}
\end{cases}
$$

| Loss | 작은 오차 | 큰 오차 | 이상치 |
| --- | --- | --- | --- |
| MSE (L2) | 부드러움 | 제곱으로 폭증 | 취약 |
| L1 | 기울기 일정 | 선형 | 강함 |
| **SmoothL1** | MSE처럼 | L1처럼 | 강함 |

---

## 5. 문제의 출발점: 망가진 기본 증강

문제 노트북에 처음 주어진 `train_transform`은 **일부러 과하게** 설정돼 있었다.

```python
shift = 0.80               # 이미지의 80%까지 이동 → 얼굴이 화면 밖으로
shear = (50.0, 50.0)       # 50도 기울임 → 얼굴이 심하게 찌그러짐
tilt = 0.0                 # 회전은 0 → 정작 필요한 '기울어진 얼굴'은 안 만듦
mask_probability = 0.95    # 거의 매번 가림
mask_area = (0.02, 0.12)   # 최대 12% 영역 가림

train_transform = T.Compose([
    T.RandomHorizontalFlip(p=0.5),
    T.RandomAffine(degrees=0, translate=(shift, shift), ...),
    T.RandomAffine(degrees=0, shear=shear, ...),
    T.RandomRotation(degrees=tilt, ...),
    T.ToTensor(),
    T.RandomErasing(p=mask_probability, scale=mask_area, ratio=(0.5, 2.0), value=mean),
    T.Normalize(mean, std),
])
```

| 파라미터 | 문제점 |
| --- | --- |
| `shift=0.80` | 얼굴이 잘려 나가 나이 단서(주름·피부 등) 자체가 사라짐 |
| `shear=50` | 현실에 없는 왜곡 → 오히려 **새로운 분포 차이**를 만듦 |
| `tilt=0` | 실제 CCTV처럼 **고개가 기운 얼굴**은 학습 못 함 |
| `p=0.95` | 거의 모든 사진이 가려짐 → 학습 신호 약화 |

👉 증강은 "많이·세게"가 아니라 **평가 데이터에서 실제로 일어날 변화만, 현실적인 강도로**.

---

## 6. 내 답안: 현실적인 범위로 조정

```python
shift = 0.04               # 4% 정도만 이동 → 얼굴이 살짝 치우친 정도
shear = (10.0, 10.0)       # 약한 비스듬함 → 측면 카메라 각도 흉내
tilt = 10.0                # ±10도 회전 → 고개 기울기
mask_probability = 0.10    # 10%만 가림
mask_area = (0.01, 0.04)   # 작은 영역 (손·안경·머리카락 정도)

train_transform = T.Compose([
    T.RandomHorizontalFlip(p=0.5),
    T.RandomAffine(degrees=tilt, translate=(shift, shift), shear=shear,
                   interpolation=InterpolationMode.BILINEAR, fill=fill),
    T.RandomRotation(degrees=tilt, interpolation=InterpolationMode.BILINEAR,
                     expand=False, fill=fill),
    T.ToTensor(),
    T.RandomErasing(p=mask_probability, scale=mask_area,
                    ratio=(0.5, 2.0), value='random'),
    T.Normalize(mean, std),
])
```

| 변경 | 이전 → 이후 | 의도 |
| --- | --- | --- |
| Affine 2개 | 이동/기울임 분리 → **하나로 합침** | 보간을 한 번만 → 화질 열화 감소 |
| `translate` | 0.80 → **0.04** | 얼굴은 화면 안에 유지 |
| `shear` | 50° → **10°** | 현실적인 비스듬한 각도 |
| 회전 | 0° → **±10°** | 기울어진 얼굴 대응 (분포 차이 핵심) |
| Erasing 확률 | 0.95 → **0.10** | 가끔만 가림 |
| Erasing 크기 | 2~12% → **1~4%** | 작은 가림만 |
| Erasing 값 | `mean`(회색) → **`'random'`** | 노이즈로 채워 특정 색에 의존하지 않게 |

### 증강 고를 때 주의 (얼굴 나이 예측)

| 증강 | 적합? | 이유 |
| --- | --- | --- |
| `RandomHorizontalFlip` | ✅ | 좌우 반전해도 나이는 그대로 |
| 작은 회전 / Affine | ✅ | CCTV 각도 차이 대응 |
| 작은 `RandomErasing` | ✅ | 부분 가림 대응 |
| `RandomVerticalFlip` | ❌ | 거꾸로 된 얼굴은 현실에 없음 |
| 강한 `ColorJitter` / 흑백화 | ⚠️ | 피부톤·머리색(흰머리)이 **나이 단서**일 수 있음 |
| `Resize` / `RandomResizedCrop` | ❌ | 입력은 반드시 112 × 112 유지 |

### 변환 순서 규칙

- PIL 이미지용 변환(Flip, Affine, Rotation) → `ToTensor()` → **텐서용** `RandomErasing` → `Normalize`
- `RandomErasing`은 텐서에만 동작하므로 반드시 `ToTensor()` **뒤**에 둔다
- `fill=(124, 116, 104)`: 회전·이동으로 생긴 빈 공간을 ImageNet 평균색(0~255 스케일)으로 채움 → 정규화 후 거의 0

---

## 7. 모델 구조 훑어보기: TinyViT 5M

| 단계 | 구성 | 출력 크기 (112 입력 기준) |
| --- | --- | --- |
| `PatchEmbed` | Conv(stride 2) × 2 | `[B, 64, 28, 28]` |
| Stage 0 | **MBConv** × 2 (CNN) | `28 × 28` |
| Stage 1 | PatchMerging + TinyViTBlock × 2 | `14 × 14` |
| Stage 2 | PatchMerging + TinyViTBlock × 6 | `7 × 7` |
| Stage 3 | PatchMerging + TinyViTBlock × 2 | `4 × 4` |
| Head | 평균 풀링 → LayerNorm → `Linear(320, 1)` | `[B, 1]` |

- **MBConv**: 채널 확장 → depthwise conv → 채널 축소 + residual (앞단은 CNN으로 지역 특징)
- **TinyViTBlock**: Window Attention(작은 창 안에서만 self-attention) → local conv → MLP
- 사전학습(224 입력) 가중치를 112 입력에 맞추려고 **상대 위치 bias만 bicubic 보간**
- 원래 1000-클래스 head를 불러온 뒤 `head.fc`를 **출력 1개**로 교체 → 회귀용

```python
self.head = ClassifierHead(320, num_classes=1000)
load_pretrained_weights(self)          # strict=True 로 1000-클래스 가중치 로드
self.head.fc = nn.Linear(320, 1)       # 나이 1개 출력으로 교체
```

---

## 8. 검증 흐름

- 매 epoch: 학습 Loss·train CS@10 / val Loss·val CS@10 기록
- **val CS@10이 최고일 때만** 체크포인트 저장 (`best_cs10` 비교)
- 검증에는 `eval_transform`(ToTensor + Normalize만) → 증강 없음, `@torch.no_grad()`

👉 train CS@10은 높은데 val CS@10이 낮다면 = **분포 차이를 아직 못 메운 것** → 증강 범위를 조정해 볼 신호

---

## 핵심 정리

| 개념 | 한 줄 요약 |
| --- | --- |
| 분포 차이 | train은 정면, val/test는 비정면 → 증강으로 train을 현실처럼 |
| 회귀 출력 | head를 `Linear(320, 1)`로 교체, 라벨은 `float` 나이 |
| CS@10 | 오차 10세 이하 비율, 높을수록 좋음 |
| SmoothL1Loss | 작은 오차는 MSE, 큰 오차는 L1 → 이상치에 강함 |
| 과한 증강 | shift 0.8, shear 50 → 얼굴이 사라지고 오히려 새로운 분포 차이 |
| 적절한 증강 | ±10° 회전, 4% 이동, 10° shear, 가끔 작은 가림 |
| 변환 순서 | PIL 변환 → ToTensor → RandomErasing → Normalize |
| Full Fine-Tuning | 전체 파라미터 학습 → 증강 효과가 backbone까지 반영됨 |

> **오늘의 핵심:** 증강은 "세게"가 아니라 "평가 환경을 닮게" — 테스트에서 실제로 일어날 변화(기울기·치우침·가림)만 현실적인 강도로 넣는다.
