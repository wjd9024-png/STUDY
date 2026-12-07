# 부분 미세조정 — 학습 구간 고정, Loss 직접 구현, 하이퍼파라미터 튜닝

> 2026-12-08 · AI 실습 P2_1: P1_1의 연장. 이번엔 데이터가 아니라 **모델 쪽**(학습 구간·Loss·하이퍼파라미터)을 고쳐서 패션 이미지 20종 분류 macro-F1 올리기

---

## 1. 문제 상황

- 패션 상품 이미지 → **20클래스 분류** (RGB, 높이 80 × 너비 60, **리사이즈 금지**)
- 모델: **TinyViT 5M** `dist_in22k_ft_in1k` (사전학습 가중치 로컬 파일)
- 데이터 분할·전처리·DataLoader·학습/평가 코드는 **고정**
- 고칠 수 있는 것은 세 가지뿐

| Task | 수정 대상 | 내용 |
| --- | --- | --- |
| A | `FashionModel` | 어디를 고정하고 어디를 학습할지 (`requires_grad_`, `no_grad`, `train/eval`) |
| B | `custom_loss(logits, targets)` | 분류 Loss를 **텐서 연산으로 직접** 구현 |
| C | `batch_size`, `learning_rate`, `epochs` | 하이퍼파라미터 비교 후 최종 선택 |

### P1_1 / P1_2 / P2_1 비교

| 구분 | P1_1 | P1_2 | **P2_1** |
| --- | --- | --- | --- |
| 태스크 | 6클래스 분류 | 나이 회귀 | **20클래스 분류** |
| 학습 방식 | Linear Probing | Full Fine-Tuning | **부분 Fine-Tuning** |
| 고치는 곳 | 데이터 구성 + 증강 | 증강 | **학습 구간 + Loss + 하이퍼파라미터** |
| 지표 | macro-F1 | CS@10 | macro-F1 |

👉 P1은 "모델 고정, 데이터 수정" / P2는 "데이터 고정, **모델·학습 방법 수정**"

---

## 2. 모델 구조와 입력 크기 변화 (80 × 60 입력)

| 단계 | 구성 | 출력 크기 | P2_1에서 |
| --- | --- | --- | --- |
| `patch_embed` | Conv(stride 2) × 2 | `[B, 64, 20, 15]` | 🔒 고정 |
| `stages[0]` | MBConv × 2 | `[B, 64, 20, 15]` | 🔒 고정 |
| `stages[1]` | PatchMerging + TinyViTBlock × 2 (window 3) | `[B, 128, 10, 8]` | 🔒 고정 |
| `stages[2]` | PatchMerging + TinyViTBlock × 6 (window 5) | `[B, 160, 5, 4]` | 🔥 학습 |
| `stages[3]` | PatchMerging + TinyViTBlock × 2 (window 3) | `[B, 320, 3, 2]` | 🔥 학습 |
| `head` | 평균 풀링 → `LayerNorm` → `Linear(320, 20)` | `[B, 20]` | 🔥 학습 |

- stride 2, padding 1, kernel 3 → `out = ⌊(n − 1) / 2⌋ + 1` → 80→40→20, 60→30→15
- 홀수 크기에서 올림이 일어나 15→8, 5→3 처럼 됨
- 해상도가 window 크기의 배수가 아니면 `TinyViTBlock`이 오른쪽·아래에 **padding 후 attention, 끝나고 잘라냄**
- 왜 앞쪽을 고정하나?
  - 앞단 = 엣지·질감 같은 **범용 저수준 특징** → 사전학습 그대로 써도 충분
  - 뒷단 = 클래스에 가까운 **고수준 특징** → 새 데이터(패션)에 맞게 조정할 가치가 큼
  - 학습 파라미터·메모리·시간 절약, 적은 데이터에서 과적합 위험 감소

---

## 3. Task A: 학습 구간 설정

### 원래 코드 (Linear Probing — `fc`만 학습)

```python
self.requires_grad_(False)
self.head.fc.requires_grad_(True)

def forward(self, x):
    self.patch_embed.eval()
    self.stages.eval()
    self.head.norm.eval()
    with torch.no_grad():
        x = self.patch_embed(x)
        x = self.stages[0](x)
        x = self.stages[1](x)
        x = self.stages[2](x)
        x = self.stages[3](x)
        x = x.mean(dim=(2, 3))
        x = self.head.norm(x)
    return self.head.fc(x)
```

### 내 답안 (stages[2], stages[3], head 학습)

```python
self.requires_grad_(False)                          # 일단 전부 고정
for module in (self.stages[2], self.stages[3], self.head):
    module.requires_grad_(True)                     # 뒤쪽만 다시 학습 가능

def forward(self, x):
    # 고정 구간은 BN 통계도 갱신되지 않도록 eval/no_grad로 실행
    self.patch_embed.eval()
    self.stages[0].eval()
    self.stages[1].eval()
    with torch.no_grad():
        x = self.patch_embed(x)
        x = self.stages[0](x)
        x = self.stages[1](x)
    x = self.stages[2](x)       # no_grad 밖 → 그래프 기록, 역전파됨
    x = self.stages[3](x)
    x = x.mean(dim=(2, 3))
    x = self.head.norm(x)
    return self.head.fc(x)
```

### 세 가지 도구는 하는 일이 다르다 ⭐

| 도구 | 막는 것 | 안 막는 것 |
| --- | --- | --- |
| `requires_grad_(False)` | 해당 **파라미터의 gradient** 계산 → 가중치 갱신 X | BN `running_mean/var` 갱신 (train 모드면 계속 바뀜) |
| `module.eval()` | BN이 **배치 통계 대신 저장된 통계** 사용, running 통계 갱신 X / Dropout 끔 | gradient 계산 |
| `with torch.no_grad()` | 이 블록 안의 연산을 **계산 그래프에 기록 안 함** → 메모리·속도 절약 | BN 통계 갱신 (모드와 무관) |

- "고정 구간은 **가중치와 BN 통계 둘 다** 바뀌면 안 된다" → `requires_grad_(False)` + `eval()` 둘 다 필요
- `no_grad`는 고정 구간에 대해 **역전파 메모리를 아끼는 최적화** (어차피 grad 필요 없으니)

### ⚠️ 놓치기 쉬운 포인트

1. **`eval()`을 `__init__`이 아니라 `forward`에서 호출하는 이유**
   - 학습 루프의 `train_one_epoch`가 매 epoch `model.train()`을 호출 → 모든 하위 모듈이 다시 train 모드로 바뀜
   - 그래서 forward 때마다 고정 구간을 `eval()`로 되돌려야 BN 통계가 안 바뀜
   - 검증 때는 `model.eval()`이 전체를 eval로 → "검증 시 모델 전체 평가 모드" 조건도 만족
2. **`no_grad` 범위를 학습 구간까지 넓히면 안 됨**
   - 원래 코드처럼 `stages[2]`까지 `no_grad` 안에 두면 `requires_grad=True`여도 그래프가 없어서 **gradient가 흐르지 않음** → 학습 안 됨
3. **학습 구간은 `eval()` 호출하지 않기** → `stages[2]`, `stages[3]`의 BN은 train 모드로 새 데이터 통계에 적응
4. `head.norm`은 `LayerNorm` → running 통계가 없어서 train/eval 차이 없음, 학습 대상
5. optimizer에는 `model.parameters()` 전체가 들어가지만, 고정 파라미터는 `.grad`가 `None`이라 **Adam이 건너뜀**

### 검증 방법 (직접 확인해 볼 것)

```python
trainable = sum(p.numel() for p in model.parameters() if p.requires_grad)
total = sum(p.numel() for p in model.parameters())
print(f'학습 파라미터: {trainable:,} / {total:,}')

# 학습 1 step 전후로 고정 구간의 BN running_mean이 그대로인지
before = model.stages[1].downsample.conv1.bn.running_mean.clone()
# ... 한 step 학습 ...
print(torch.equal(before, model.stages[1].downsample.conv1.bn.running_mean))  # True여야 함
```

---

## 4. Task B: Loss 직접 구현

### 규칙

- 입력: `logits` `(B, C)` (softmax 전), `targets` `(B,)` 정수
- 출력: **배치 평균 스칼라**, `logits`와 같은 device, **역전파 가능**
- ✅ 허용: `log_softmax`, `softmax`, `one_hot`, `gather`, `sum`, `mean`, `log`, `exp`, `clamp` 등 **단위 연산**
- ❌ 금지: `F.cross_entropy`, `nn.CrossEntropyLoss`, `F.nll_loss`, `F.kl_div`, `sigmoid_focal_loss` 등 **완성형 Loss** (감싸서 호출해도 금지)
- ❌ 금지: `detach()`, `item()`, NumPy 변환으로 **그래프 끊기**

### 내 선택: Soft macro-F1 Loss

평가 지표가 macro-F1이니, **지표 자체를 미분 가능하게 바꿔서** 직접 최적화하자는 아이디어.

```python
def custom_loss(logits, targets):
    """미분 가능한 macro-F1 대리 손실"""
    probabilities = F.softmax(logits, dim=1)                       # (B, C)
    target_one_hot = F.one_hot(targets.long(),
                               num_classes=logits.shape[1]).to(logits.dtype)

    true_positive  = (probabilities * target_one_hot).sum(dim=0)         # (C,)
    false_positive = (probabilities * (1 - target_one_hot)).sum(dim=0)
    false_negative = ((1 - probabilities) * target_one_hot).sum(dim=0)

    class_f1 = (2 * true_positive) / (
        2 * true_positive + false_positive + false_negative
    ).clamp_min(1e-8)                                                    # 0으로 나누기 방지
    return 1 - class_f1.mean()
```

- 원래 F1은 `argmax` 후 0/1로 세기 때문에 **미분 불가능**
- 확률을 그대로 써서 TP/FP/FN을 **"부드럽게(soft)"** 셈 → 미분 가능
- `sum(dim=0)` = **배치 방향으로** 클래스별 합 → 클래스마다 F1 → 평균 = macro
- `1 - F1` → F1이 클수록 Loss가 작아짐

| 항목 | 하드 (평가용) | 소프트 (Loss용) |
| --- | --- | --- |
| TP | 예측 = 정답 = c 인 개수 | 정답이 c인 샘플들의 `p_c` 합 |
| FP | 예측 c, 정답 아님 | 정답이 c가 아닌 샘플들의 `p_c` 합 |
| FN | 정답 c, 예측 아님 | 정답이 c인 샘플들의 `1 − p_c` 합 |

### ⚠️ Soft F1의 한계

- **배치 단위로** 계산 → batch 64에 20클래스면 어떤 클래스는 배치에 **하나도 없을 수 있음**
  - 그 클래스는 TP = 0, FN = 0 → F1 = 0 → Loss에 상수처럼 끼어들고, FP만 줄이는 방향으로 학습
  - batch가 작을수록 추정이 흔들림 → batch_size 선택과 엮여 있음
- 초기에 gradient가 CE보다 약할 수 있음 → 항상 CE보다 좋은 건 아님, **validation으로 비교**해야 함

### 다른 후보들 (직접 구현 예시)

```python
# 1) Cross Entropy — 가장 기본
def ce_loss(logits, targets):
    log_probs = F.log_softmax(logits, dim=1)
    return -log_probs.gather(1, targets.unsqueeze(1)).squeeze(1).mean()

# 2) Label Smoothing CE — 정답에 1 - ε, 나머지에 ε/(C-1) → 과신 방지
def ls_ce_loss(logits, targets, eps=0.1):
    C = logits.shape[1]
    log_probs = F.log_softmax(logits, dim=1)
    smooth = torch.full_like(log_probs, eps / (C - 1))
    smooth.scatter_(1, targets.unsqueeze(1), 1 - eps)
    return -(smooth * log_probs).sum(dim=1).mean()

# 3) Focal Loss — 쉬운 샘플의 가중치를 낮추고 어려운 샘플에 집중
def focal_loss(logits, targets, gamma=2.0):
    log_pt = F.log_softmax(logits, dim=1).gather(1, targets.unsqueeze(1)).squeeze(1)
    pt = log_pt.exp()
    return (-(1 - pt) ** gamma * log_pt).mean()
```

| Loss | 아이디어 | 언제 유리 |
| --- | --- | --- |
| Cross Entropy | 정답 확률의 −log | 기본값, 안정적 |
| Label Smoothing CE | 정답을 1이 아닌 1−ε로 | 과신·과적합 줄이기 |
| Focal | `(1 − p_t)^γ` 가중치 | 어려운/소수 클래스 집중 |
| **Soft macro-F1** | 지표를 직접 최적화 | 지표가 macro-F1일 때, 큰 batch에서 |

- `log(softmax(x))` 대신 `log_softmax(x)` → 내부에서 `logsumexp`로 계산해 **수치적으로 안정**

---

## 5. Task C: 하이퍼파라미터

```python
batch_size = 64
learning_rate = 0.0002   # 기본 0.0003 → 낮춤
epochs = 25              # 기본 20 → 늘림
```

| 실험 | batch_size | learning_rate | epochs | 의도 |
| --- | --- | --- | --- | --- |
| 1 (기본) | 64 | 3e-4 | 20 | 기준선 |
| 2 | 64 | **2e-4** | **25** | 학습 파라미터가 늘었으니 lr 낮추고, 대신 epoch 늘려 보충 |

- 노트북의 결과 표(best val macro-F1, epoch별 값)는 아직 **"실행 후 기입"으로 비어 있음** → 다시 돌려서 채워야 함
- 고민한 포인트
  - Linear Probing보다 **훨씬 많은 파라미터**(stage 2·3 전체)를 건드림 → 사전학습 가중치를 크게 망가뜨리지 않으려면 lr를 낮추는 게 안전
  - 스케줄러가 없음 → lr이 끝까지 그대로라 큰 lr이면 후반에 진동
  - Soft F1은 배치 통계라 batch를 너무 줄이면 Loss가 불안정
  - 체크포인트는 **best val macro-F1 시점**에만 저장 → epoch을 늘려도 과적합 구간이 결과를 덮어쓰진 않음

| 하이퍼파라미터 | 크게 하면 | 작게 하면 |
| --- | --- | --- |
| `learning_rate` | 빠르지만 진동·사전학습 지식 손상 | 안정적이지만 느림 |
| `batch_size` | gradient 안정, soft F1 추정 정확, 메모리↑ | 노이즈↑ (일반화엔 도움될 수도) |
| `epochs` | 충분히 수렴, 과적합 위험 | 덜 학습 |

---

## 6. 제출 체크리스트

- [ ] 고정 구간 / 학습 구간과 그걸 위해 고친 코드
- [ ] 선택한 Loss, 직접 구현 코드, **선택 이유 (주석)**
- [ ] 비교한 하이퍼파라미터와 validation 결과, 최종 설정
- [ ] epoch별 validation macro-F1과 best macro-F1
- [ ] 결과를 만든 **바로 그** 체크포인트 `outputs/P2_1_<수험번호>.pt`

---

## 핵심 정리

| 개념 | 한 줄 요약 |
| --- | --- |
| 부분 Fine-Tuning | 앞단(범용 특징)은 고정, 뒷단(고수준 특징)+head만 학습 |
| `requires_grad_(False)` | 가중치 갱신만 막음, BN 통계는 못 막음 |
| `eval()` | BN running 통계 고정·Dropout 끔 → `forward`에서 매번 호출 (`model.train()`이 덮어쓰므로) |
| `no_grad` | 그래프 기록 X → 고정 구간에만, 학습 구간까지 넣으면 학습이 안 됨 |
| 완성형 Loss 금지 | `log_softmax`, `one_hot`, `gather` 같은 단위 연산으로 수식을 직접 |
| Soft macro-F1 | 확률로 TP/FP/FN을 세서 `1 − 평균 F1`, 배치에 없는 클래스 주의 |
| CE 직접 구현 | `-log_softmax(logits).gather(1, targets[:, None]).mean()` |
| 하이퍼파라미터 | 학습 범위가 넓어지면 lr↓, 스케줄러 없으면 epoch로 보충 |

> **오늘의 핵심:** "고정"은 한 줄로 끝나지 않는다 — 가중치는 `requires_grad_`, BN 통계는 `eval()`, 메모리는 `no_grad`가 각각 담당하고, `model.train()`이 모드를 덮어쓴다는 것까지 챙겨야 진짜로 얼어 있다.
