# 전체 미세조정 — 증강 + TinyViT 내부 구조(window attention, 상대 위치 bias) 뜯어보기

> 2026-12-12 · AI 실습 P2_2: P2_1과 같은 패션 20종 데이터로 이번엔 **전체 파라미터를 학습**하고, 결과를 Kaggle에 `test.csv`로 제출해 **accuracy**로 채점받기

---

## 1. 문제 상황

- 패션 상품 이미지 → **20클래스 분류** (높이 80 × 너비 60 유지)
- 학습 데이터: 클래스당 **600장 × 20 = 12,000장으로 고정** (적은 클래스는 같은 이미지 반복) / 검증 2,500장
- 모델: TinyViT 5M, 사전학습 가중치 파일 그대로 사용, **전체 파라미터 학습**
- 고칠 수 있는 곳(`# 수정 가능`): 학습 증강, 모델 구조, 하이퍼파라미터 (전부 고칠 필요는 없음)
- 추론 셀이 `test.csv`의 `answer` 열을 채움 → **파일 이름 그대로** Kaggle 제출

### P2_1 vs P2_2

| 구분 | P2_1 | **P2_2** |
| --- | --- | --- |
| 학습 방식 | 부분 Fine-Tuning (stage 2·3 + head) | **Full Fine-Tuning** |
| 데이터 | 원본 분포 (불균형) | **클래스당 600장으로 균형** |
| 지표 | macro-F1 | **accuracy** (Kaggle) |
| 고친 곳 | 학습 구간 + Loss + 하이퍼파라미터 | **증강 + 하이퍼파라미터** |

👉 학습 데이터가 이미 **균형**이라 macro-F1 대신 accuracy로 봐도 크게 무리가 없다. 불균형 대응(오버샘플링·F1 Loss)은 빠지고, 대신 "전체를 학습할 때 과적합을 어떻게 막느냐"가 핵심이 된다.

---

## 2. 내가 바꾼 것

### 2-1. 증강 (`train_transform`)

```python
# 기본: 증강 없음
train_transform = T.Compose([
    T.ToPILImage(),
    T.ToTensor(),
    T.Normalize(mean, std),
])

# 내 답안
train_transform = T.Compose([
    T.ToPILImage(),
    T.RandomHorizontalFlip(p=0.5),
    T.RandomAffine(
        degrees=7,
        translate=(0.04, 0.04),
        scale=(0.95, 1.05),
        interpolation=T.InterpolationMode.BILINEAR,
        fill=(124, 116, 104),
    ),
    T.ColorJitter(brightness=0.15, contrast=0.15, saturation=0.12, hue=0.02),
    T.ToTensor(),
    T.Normalize(mean, std),
])
```

| 증강 | 왜 넣었나 | 강도를 약하게 둔 이유 |
| --- | --- | --- |
| `RandomHorizontalFlip` | 옷·신발·가방은 좌우 반전해도 같은 클래스 | – |
| `RandomAffine` | 상품 사진마다 살짝 다른 위치·크기·기울기 | 80×60은 작아서 크게 밀면 물체가 잘려 나감 |
| `ColorJitter` | 촬영 조명 차이 | **`hue=0.02`** — 패션은 색 자체가 단서일 수 있어 색상은 거의 안 건드림 |

### ⭐ `fill=(124, 116, 104)`의 정체

회전·이동하면 빈 공간이 생기고 그걸 `fill` 색으로 채운다. 이 숫자는 **ImageNet 평균 × 255**다.

| 채널 | mean | × 255 |
| --- | --- | --- |
| R | 0.485 | 123.7 → **124** |
| G | 0.456 | 116.3 → **116** |
| B | 0.406 | 103.5 → **104** |

→ 이 색은 `Normalize(mean, std)`를 거치면 **≈ 0**이 된다. 기본값(검정 0)으로 채우면 정규화 후 `-2` 근처의 극단값이 생겨 모델이 "가장자리 검은 띠"를 특징으로 배울 수 있는데, 평균색으로 채우면 **아무 정보 없는 값(0)** 이 된다.

### 2-2. 하이퍼파라미터

```python
batch_size = 64
learning_rate = 0.0002   # 기본 0.0003 → 낮춤
epochs = 25              # 기본 20 → 늘림
```

- 전체 파라미터를 학습 → 앞단(엣지·질감 같은 범용 특징)까지 움직임 → lr이 크면 **사전학습 지식이 망가짐(catastrophic forgetting)** → lr을 낮춤
- 증강을 넣으면 매 epoch 보는 이미지가 조금씩 달라져 **수렴이 느려짐** → epoch을 늘려 보충
- 체크포인트는 **best val accuracy일 때만** 저장 → epoch을 늘려도 과적합된 후반 가중치가 제출되지는 않음

---

## 3. TinyViT 내부 구조 뜯어보기

P2_1 노트에서는 stage별 출력 크기만 봤다. 이번엔 "모델 구조도 수정 가능"이라 블록 안쪽을 읽어 봤다.

### 3-1. 전체 흐름 복습

| 단계 | 구성 | 출력 |
| --- | --- | --- |
| `patch_embed` | Conv(s2) → GELU → Conv(s2) | `[B, 64, 20, 15]` |
| `stages[0]` | **MBConv** × 2 (합성곱만) | `[B, 64, 20, 15]` |
| `stages[1]` | PatchMerging + TinyViTBlock × 2, window 3 | `[B, 128, 10, 8]` |
| `stages[2]` | PatchMerging + TinyViTBlock × 6, window 5 | `[B, 160, 5, 4]` |
| `stages[3]` | PatchMerging + TinyViTBlock × 2, window 3 | `[B, 320, 3, 2]` |
| head | 공간 평균 → LayerNorm → Linear(320, 20) | `[B, 20]` |

👉 앞쪽은 **CNN**(지역 특징), 뒤쪽은 **Transformer**(전역 관계) — 하이브리드 구조.

### 3-2. MBConv (stage 0)

```python
x = act1(conv1(x))      # 1×1: 채널 64 → 256 (확장)
x = act2(conv2(x))      # 3×3 depthwise (groups=hidden_dim): 채널별로 따로 공간 필터
x = conv3(x)            # 1×1: 256 → 64 (축소), BN weight를 0으로 초기화
return act3(x + shortcut)
```

- **depthwise conv**: 채널마다 독립된 3×3 필터 → 일반 conv보다 연산량이 훨씬 적음
- `conv3`의 BN `weight = 0` 초기화 → 처음엔 블록 출력이 0이라 `x + shortcut ≈ shortcut` → **블록이 항등 함수로 시작**해 깊어도 학습이 안정적

### 3-3. TinyViTBlock: window로 쪼개서 attention

이미지 전체 토큰끼리 attention하면 비용이 `O(N²)` → 작은 window 안에서만 attention한다.

```python
# [B, H, W, C] 기준
pad_h = (window - height % window) % window   # window의 배수가 되도록 오른쪽·아래 padding
pad_w = (window - width % window) % window
x = F.pad(x, (0, 0, 0, pad_w, 0, pad_h))

# 이미지 → window 묶음
x = x.reshape(B, num_h, window, num_w, window, C)
x = x.transpose(2, 3).reshape(-1, window * window, C)   # [B·창개수, 창 안 토큰 수, C]
x = self.attn(x)

# window 묶음 → 이미지, padding 잘라내기
x = x.reshape(B, num_h, num_w, window, window, C)
x = x.transpose(2, 3).reshape(B, padded_h, padded_w, C)
x = x[:, :height, :width, :]
```

- `F.pad`의 인자는 **마지막 차원부터** (앞뒤) 쌍 → `(C 앞, C 뒤, W 앞, W 뒤, H 앞, H 뒤)` = 채널은 안 건드리고 W·H 뒤쪽만 채움
- `transpose(2, 3)`이 핵심: `(num_h, window, num_w, window)` → `(num_h, num_w, window, window)`로 바꿔야 **같은 창에 속한 토큰끼리** 붙는다

80×60 입력에서 실제로 계산해 보면:

| stage | 특징 맵 | window | padding 후 | 창 개수 | 창당 토큰 |
| --- | --- | --- | --- | --- | --- |
| 1 | 10 × 8 | 3 | 12 × 9 | 4 × 3 = 12 | 9 |
| 2 | 5 × 4 | 5 | 5 × 5 | **1** | 25 |
| 3 | 3 × 2 | 3 | 3 × 3 | **1** | 9 |

👉 stage 2·3은 창이 **하나뿐** → 사실상 특징 맵 전체에 대한 **전역 attention**. 입력이 작아서 window를 3·5·3으로 줄인 이유가 여기 있다 (원래 224 입력에선 7·14·7).

블록의 나머지:

```python
x = shortcut + x            # attention 잔차
x = local_conv(x)           # 3×3 depthwise conv: window 경계 너머 이웃 정보 섞기
x = x + self.mlp(x)         # MLP 잔차
```

- window attention은 창 경계를 못 넘음 → **`local_conv`가 창 사이를 이어 주는 역할**

### 3-4. Multi-head attention과 QKV 배치

```python
qkv = self.qkv(x).reshape(B, N, num_heads, 3 * head_dim)
qkv = qkv.transpose(1, 2)                 # [B, heads, N, 3·head_dim]
q, k, v = qkv.chunk(3, dim=-1)
attention = (q * self.scale) @ k.transpose(-2, -1)   # scale = head_dim ** -0.5
```

- 체크포인트는 **head마다 [Q, K, V]가 붙어 있는** 순서로 저장됨 → `reshape(..., heads, 3·head_dim)` 후 `chunk(3)`
- 흔한 구현처럼 `reshape(B, N, 3, heads, head_dim)`으로 나누면 **shape은 맞는데 값이 엉뚱하게 섞여** 에러 없이 성능만 떨어진다 → 사전학습 가중치 쓸 땐 원본 구현의 배치 순서를 따라야 함
- `scale = 1/√head_dim`: 내적 값이 차원 따라 커져 softmax가 한쪽으로 쏠리는 걸 막음

### 3-5. 상대 위치 bias ⭐

Transformer는 토큰 순서를 모른다 → "두 토큰이 얼마나 떨어져 있나"에 따라 attention 점수에 **학습 가능한 bias**를 더한다.

```python
coords = torch.stack(torch.meshgrid(torch.arange(w), torch.arange(w), indexing="ij")).flatten(1)
offsets = (coords[:, :, None] - coords[:, None, :]).abs()   # 모든 토큰 쌍의 |Δy|, |Δx|
bias_indices = offsets[0] * w + offsets[1]                   # (|Δy|, |Δx|) → 표의 칸 번호
self.attention_biases = nn.Parameter(torch.zeros(num_heads, w * w))

# forward
bias = self.attention_biases[:, self.attention_bias_idxs]   # [heads, N, N]
attention = (attention + bias.unsqueeze(0)).softmax(dim=-1)
```

- 표 크기는 head당 `w × w` 칸뿐 — `|Δy|, |Δx|` **절대값**을 쓰므로 위/아래, 좌/우를 구분하지 않음
- `register_buffer(..., persistent=False)`: 인덱스는 학습 대상도 아니고 체크포인트에도 저장 안 함 (생성자에서 다시 계산 가능하니까)

### 3-6. window 크기가 바뀌면 bias 표를 보간

사전학습은 window 7·14·7인데 이 노트북은 3·5·3 → `attention_biases`의 shape이 달라 그대로 못 넣는다.

```python
if name.endswith('attention_biases') and value.shape != target[name].shape:
    num_heads, length = value.shape
    old_window = int(length ** 0.5)          # 예: 49 → 7
    new_window = int(target[name].shape[1] ** 0.5)  # 예: 9 → 3
    weights[name] = F.interpolate(
        value.float().reshape(1, num_heads, old_window, old_window),
        size=(new_window, new_window), mode='bicubic', antialias=True,
    ).reshape(num_heads, new_window * new_window)
model.load_state_dict(weights, strict=True)
```

- bias 표를 **작은 이미지처럼** 보고 bicubic으로 줄임 → "가까울수록 어떤 bias"라는 경향은 유지
- `antialias=True`: 크게 줄일 때(14→5) 계단 현상 완화
- `strict=True`: 이름·shape이 하나라도 안 맞으면 에러 → **조용히 일부만 로드되는 사고 방지**
- head는 먼저 `num_classes=1000`으로 만들어 ImageNet 가중치를 다 받은 뒤 `Linear(320, 20)`으로 **교체** → strict 로드와 새 클래스 수를 동시에 만족시키는 패턴

---

## 4. 더 해볼 수 있었던 것 (아이디어)

이번 답안엔 넣지 않았지만 "수정 가능" 범위 안에서 시도해 볼 후보:

| 아이디어 | 기대 효과 |
| --- | --- |
| `AdamW` + weight decay | 전체 학습 시 과적합 억제 |
| Cosine 스케줄러 / warmup | 초반엔 사전학습 가중치 보호, 후반엔 lr↓로 진동 감소 |
| Layer-wise lr (앞단 lr 작게) | 범용 특징은 조금만, head 쪽은 많이 수정 |
| Label smoothing CE | 과신 방지, accuracy 소폭 개선되는 경우 많음 |

---

## 5. 제출 체크리스트

- [ ] `student_id` 입력 후 커널·GPU 확인 셀 통과
- [ ] 학습 → `outputs/P2_2_<수험번호>.pt`에 **best val accuracy** 체크포인트 저장
- [ ] 추론 셀 실행 → `test.csv`의 `answer`가 0~19 정수로 채워졌는지 확인
- [ ] `test.csv`를 **이름 변경 없이** Kaggle에 제출

---

## 핵심 정리

| 개념 | 한 줄 요약 |
| --- | --- |
| Full Fine-Tuning | 전체를 학습 → lr을 낮춰 사전학습 지식 보호, 증강으로 과적합 억제 |
| `fill` = 평균색 | 정규화 후 0이 되어 빈 공간이 "정보 없음"이 됨 |
| `hue` 작게 | 색이 클래스 단서일 수 있는 데이터는 색상 증강을 약하게 |
| MBConv | 1×1 확장 → depthwise 3×3 → 1×1 축소, 마지막 BN 0 초기화로 항등 시작 |
| Window attention | 창 안에서만 attention, 배수 안 맞으면 pad 후 잘라냄, `transpose(2,3)`으로 창 묶기 |
| `local_conv` | 창 경계를 넘어 이웃 정보를 섞어 줌 |
| QKV 배치 순서 | 체크포인트 순서와 다르게 자르면 에러 없이 성능만 떨어짐 |
| 상대 위치 bias | 두 토큰의 세로·가로 거리(절대값)별 학습 bias를 attention 점수에 더함 |
| bias 보간 | window 크기가 바뀌면 bias 표를 bicubic으로 리사이즈 후 strict 로드 |

> **오늘의 핵심:** 사전학습 모델을 다른 입력 크기에 쓰려면 "shape이 맞게"가 아니라 "의미가 맞게" 옮겨야 한다 — 위치 bias는 보간으로, QKV는 원래 배치 순서대로, 빈 공간은 평균색으로.
