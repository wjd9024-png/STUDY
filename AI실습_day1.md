# 데이터 문제 진단 — 클래스 불균형과 오버샘플링 + 증강

> 2026-12-04 · AI 실습 P1_1: 모델은 고정하고 **데이터만 고쳐서** 이미지 분류 성능(macro-F1) 올리기

---

## 1. 문제 상황

- 패션 쇼핑몰 상품 이미지 **6종 분류** (RGB, 높이 80 × 너비 60)
- "**일부** 상품만 잘못 분류된다" → 전체가 아니라 특정 클래스만 문제 → **데이터 불균형** 의심
- 제약 조건
  - 모델: **TinyViT 5M**, **Linear Probing**, 10 epoch
  - 모델·Loss·학습률·batch 크기 **고정** → 바꿀 수 있는 건 **학습 데이터 구성 + train_transform** 뿐
  - validation 데이터, `eval_transform`, 정규화 값은 변경 금지

| 항목 | 자료형 / 모양 | 의미 |
| --- | --- | --- |
| `train_images` | `uint8`, `(N, 80, 60, 3)` | 학습 이미지 (0~255) |
| `train_labels` | `int64`, `(N,)` | 클래스 번호 |
| `classes.json` | `list[str]` | 인덱스 = 클래스 번호 |

---

## 2. 데이터 때문에 성능이 떨어지는 경우들

| 원인 | 설명 |
| --- | --- |
| 데이터 부족 | 특정 상황의 사례가 부족 |
| **클래스 불균형** | 일부 클래스에 데이터가 몰려 소수 클래스를 못 배움 |
| 라벨 오류 | 정답이 잘못되었거나 기준이 제각각 |
| 낮은 품질 | 손상·흐림·가림·저해상도 |
| 다양성 부족 | 각도·조명·배경이 제한적 |
| 분포 차이 | train과 실제/평가 데이터 특성이 다름 |
| 부적절한 전처리 / 증강 | 정보 손실, 의미 훼손 |
| 중복 편중 | 같은 사례 반복 학습 |
| 분할 문제 / 데이터 누수 | 검증이 불안정하거나 평가 정보가 학습에 섞임 |
| 우연한 단서 편향 | 배경·워터마크 같은 엉뚱한 단서를 학습 |

👉 진단 방법: **클래스별 개수 막대그래프**부터 그려 본다.

```python
classes, counts = np.unique(train_labels, return_counts=True)
plt.bar(class_names, counts)
```

---

## 3. Linear Probing

- 사전학습된 backbone은 **전부 동결(freeze)**, 마지막 `Linear` 레이어(head)만 학습
- 특징 추출기는 그대로 → 모델 쪽에서 불균형을 보정할 여지가 거의 없음 → **데이터로 해결해야 함**

```python
self.backbone.requires_grad_(False)          # 전체 동결
self.backbone.head.fc.requires_grad_(True)   # 마지막 FC만 학습
```

| 방식 | 학습 대상 | 특징 |
| --- | --- | --- |
| Linear Probing | 마지막 Linear만 | 빠르고 가벼움, 특징 품질에 의존 |
| Fine-tuning | 전체(또는 일부) | 성능↑, 비용↑, 과적합 위험 |

---

## 4. 해결 전략: 오버샘플링 + 복제본에만 증강

1. 클래스별 개수를 세고 **가장 많은 클래스 개수(`max_count`)** 에 맞춘다
2. 부족한 만큼 같은 클래스 안에서 **복원 추출**(`replace=True`)로 인덱스를 더 뽑는다
3. 원본은 `flag=False`(eval_transform), **복제본은 `flag=True`(train_transform = 증강)**
   → 똑같은 이미지가 반복되는 것(중복 편중)을 증강으로 완화

```python
train_transform = T.Compose([
    T.RandomHorizontalFlip(p=0.5),
    T.ToTensor(),
    T.Normalize(mean, std),
])

def processing_training_data(labels):
    idx, augment_flags = [], []
    classes, counts = np.unique(labels, return_counts=True)
    max_count = counts.max()

    for cls, cnt in zip(classes, counts):
        cls_idx = np.flatnonzero(labels == cls)
        extra = np.random.choice(cls_idx, max_count - cnt, replace=True)

        idx.extend(cls_idx);  augment_flags.extend([False] * cnt)
        idx.extend(extra);    augment_flags.extend([True] * len(extra))

    # ⚠️ for문 "밖"에서 변환 + return
    return np.array(idx, dtype=int), np.array(augment_flags, dtype=bool)
```

### ⚠️ 실습 코드에서 발견한 실수

내 답안에서는 `np.array(...)` 변환과 `return`이 **for문 안에 들여쓰기** 되어 있었다.

- 첫 번째 클래스만 처리하고 바로 return → 나머지 클래스는 학습 데이터에서 **통째로 빠짐**
- 두 번째 반복이 있었다면 `idx`가 이미 `ndarray`라 `.extend()`에서 에러
- `assert`는 길이·타입만 검사하므로 **통과해 버림** → `plot_class_counts`로 분포를 꼭 눈으로 확인!

### Dataset에서 flag가 쓰이는 곳

```python
def __getitem__(self, index):
    image = self.images[index]
    if self.augment_flags is not None and self.augment_flags[index]:
        image = train_transform(image)   # 증강
    else:
        image = eval_transform(image)    # 원본 그대로
    return image, int(self.labels[index])
```

### 증강 고를 때 주의

| 증강 | 패션 상품에 적합? |
| --- | --- |
| `RandomHorizontalFlip` | ✅ 좌우 반전해도 같은 상품 |
| `ColorJitter` (약하게) | ✅ 조명 차이 대응 (단, 색이 클래스 단서면 주의) |
| `RandomAffine` / 작은 회전 | ✅ 촬영 각도 다양화 |
| `RandomVerticalFlip` | ❌ 신발·상의가 뒤집힌 사진은 현실에 없음 |
| `Resize` / `RandomResizedCrop`(출력 크기 변경) | ❌ 출력은 반드시 `(3, 80, 60)` 유지 |

---

## 5. 평가 지표: macro-F1

- 클래스별 F1을 구한 뒤 **단순 평균** → 샘플 수와 상관없이 모든 클래스가 같은 비중
- 불균형 데이터에서 Accuracy는 다수 클래스만 맞혀도 높게 나옴 → **macro-F1**이 소수 클래스 실패를 드러냄

```python
class_f1 = f1_score(targets, preds, labels=list(range(num_classes)),
                    average=None, zero_division=0)
macro_f1 = class_f1.mean()
```

| 지표 | 계산 | 불균형에 강한가 |
| --- | --- | --- |
| Accuracy | 맞힌 수 / 전체 | ❌ |
| micro-F1 | 전체 TP/FP/FN 합산 후 F1 | ❌ (≈ accuracy) |
| **macro-F1** | 클래스별 F1의 평균 | ✅ |
| weighted-F1 | 클래스별 F1을 샘플 수로 가중 평균 | △ |

채점 기준: macro-F1 > 0.75 High / 0.60~0.75 Mid / ≤ 0.60 Low

---

## 핵심 정리

| 개념 | 한 줄 요약 |
| --- | --- |
| 진단 | "일부 클래스만 틀린다" → 클래스별 개수부터 확인 |
| 클래스 불균형 | 다수 클래스에 편향 → 소수 클래스 F1 하락 |
| 오버샘플링 | 소수 클래스를 복원 추출로 `max_count`까지 채움 |
| 증강 flag | 원본은 그대로, 복제본에만 증강 → 중복 완화 |
| Linear Probing | backbone 동결, head만 학습 → 데이터 품질이 성능 좌우 |
| macro-F1 | 클래스별 F1 평균, 불균형 평가에 적합 |
| 함정 | `return` 들여쓰기 실수 → 클래스 하나만 학습됨, 분포 그래프로 검증 |

> **오늘의 핵심:** 모델을 못 바꾸면 데이터를 고친다 — 불균형은 오버샘플링으로 맞추고, 복제본에만 증강을 걸어 "같은 사진 반복"을 피한다.
