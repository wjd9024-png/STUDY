# AICE Associate 대비 2일차 — 제2·3·4회 실전모의고사: 다중분류(여행 테마)·이진분류(회원 이탈)·회귀(버스 운행시간)

> 2026-12-16 · Jupyter Notebook으로 갈아타고 3회를 끝까지 풀고, 2회 딥러닝 임계값·4회 빈칸 문제를 정리: merge, 날짜 파생변수, IQR clip, 인코딩 3종, stratify, 출력층/손실 함수 짝 맞추기

---

## 0. 실습 환경 — Jupyter Notebook + 함수 도움말

시험 환경과 비슷하게 **Jupyter Notebook**에서 풀기로 했다.

- AICE 폴더의 `.venv`에는 커널(`ipykernel`)만 있고 Notebook 서버가 없었다 → `.venv`에 `notebook` 설치 후 실행 (`jupyter notebook`).
- 브라우저 주소에 붙는 `?token=...`은 로그인 비밀번호 역할이므로 남에게 공유하지 않는다.

### 함수 인자가 기억 안 날 때

| 환경 | 함수 설명 창 | 자동완성 |
| --- | --- | --- |
| Jupyter | `Shift + Tab` (함수 이름 뒤 / 괄호 안) | `Tab` |
| VS Code 노트북 | `Ctrl + K` → `Ctrl + I`, 괄호 안에선 `Ctrl + Shift + Space` | `Ctrl + Space` |

- **`Shift + Tab`이 안 뜨는 이유는 설정이 아니라 셀 실행 순서**였다. 도움말은 실행 중인 커널에게 "이 객체가 뭐야?"라고 묻는 기능이라, `import pandas`나 `df`를 만드는 셀을 **먼저 실행**해야 `df.merge(`의 인자 목록이 뜬다.
- 커널을 재시작하면 변수도 다 사라진다 → 위에서부터 다시 실행.

---

## 1. 두 형식(CSV + JSON) 파일 합치기 — 3회 1번, 4회 1번

```python
import pandas as pd

df_profile = pd.read_csv('traveler_profiles.csv')
df_history = pd.read_json('traveler_booking_history.json')
df = pd.merge(df_profile, df_history, on='traveler_id')     # = df_profile.merge(df_history, on=...)
```

| 함수 | 쓰임 |
| --- | --- |
| `pd.merge(a, b, on='키')` | **같은 키 컬럼**으로 옆으로 붙이기 (SQL JOIN) — 서로 다른 정보를 가진 두 파일 |
| `pd.concat([a, b])` | **같은 컬럼 구조**를 위아래로 쌓기 — 2회처럼 분기별로 나뉜 파일 |

- 4회는 train/test를 **각각** 병합한다 (`train_df`, `test_df`). 기준 키는 `record_id`.
- 문제 유형 판별: `value_counts()` / `nunique()`로 타깃 클래스 수 확인 → 3개 이상이면 **다중분류**, 2개면 이진분류, `travel_time`처럼 연속된 숫자면 **회귀**.

---

## 2. 조건 필터링 · 정렬 · 교차표

```python
# 3회 3번 — 조건 2개는 각각 괄호 + &
cond = (df['preferred_continent'] == 'Europe') & (df['travel_style'] == 'Adventurous')
top = df[cond].sort_values('annual_income', ascending=False).head()

# 4회 2번 — "토요일 또는 일요일"은 isin이 깔끔
weekend = train_df[(train_df['bus_route_id'] == 'route_B') &
                   (train_df['day_of_week'].isin(['Saturday', 'Sunday']))]
round(weekend['travel_time'].mean(), 2)
```

- `and`/`or`가 아니라 `&`/`|`, 그리고 **각 조건마다 괄호** — 연산자 우선순위 때문에 빼면 에러.
- 주석에 남겨 둔 `df[europe_adventurous]`는 이미 걸러진 **DataFrame**을 다시 인덱스로 넣는 것이라 틀림. `df[...]` 안에는 **True/False 조건(Series)** 이 들어간다.

```python
# 2회 3번 — 등급별 이탈률
ct = pd.crosstab(df['membership'], df['churn'])
vip_rate = round(ct.loc['vip', 1] / ct.loc['vip'].sum() * 100, 2)
# pd.crosstab(..., normalize='index')를 쓰면 행별 비율이 바로 나온다
```

---

## 3. 결측치 · 문자열 치환 · 형 변환 (3회 5번, 4회 5번)

```python
df_temp['age'] = df_temp['age'].fillna(df_temp['age'].median())
df_temp['travel_style'] = df_temp['travel_style'].fillna(df_temp['travel_style'].mode()[0])

mode_val = df_temp['avg_companion_count'].mode()[0]
df_temp['avg_companion_count'] = df_temp['avg_companion_count'].replace('모름', mode_val).astype('int')
```

- `'모름'` 같은 문자열이 섞이면 컬럼 dtype이 `object`가 된다 → 치환 후 `astype(int)`.
- 주의: **`'모름'` 자체가 최빈값이면** `mode_val`이 `'모름'`이 되어 `astype` 에러. 먼저 `value_counts()`로 확인하는 습관.

### 4회 5-1 "오류 정정" — 1일차와 같은 함정

```python
train_df.dropna(subset=['weather'])                                   # ❌ 결과를 버림
train_df['temperature'].fillna(train_df['temperature'].mean())        # ❌ 버림 + mean(지시는 median)

train_df = train_df.dropna(subset=['weather'])                        # ✅
train_df['temperature'] = train_df['temperature'].fillna(train_df['temperature'].median())
```

- 오류는 두 종류: **다시 대입 안 함** + **지시와 다른 통계값(mean ↔ median)**. 문제 문구의 단어를 코드와 하나씩 대조한다.

---

## 4. 날짜 → 파생변수 (3회 6번, 4회 3번)

```python
df_temp['last_login_date'] = pd.to_datetime(df_temp['last_login_date'])
target_date = pd.to_datetime('2025-09-01')
df_temp['days_since_last_login'] = (target_date - df_temp['last_login_date']).dt.days

train_df['date'] = pd.to_datetime(train_df['date'])
train_df['month'] = train_df['date'].dt.month                       # test_df에도 똑같이!
train_df.groupby('month')['travel_time'].mean().idxmax()            # 평균이 가장 긴 달
```

| 값 | 타입 | 꺼내는 법 |
| --- | --- | --- |
| 날짜 − 날짜 | `Timedelta` | `.dt.days` (정수 일수) |
| 날짜 | `Timestamp` | `.dt.year`, `.dt.month`, `.dt.dayofweek` |

- Series에서 날짜 속성은 반드시 **`.dt`** 를 거친다 (`df['date'].month` ❌).
- 다 쓴 원본 날짜 컬럼과 ID는 `drop(columns=[...])`로 제거 — ID는 학습에 의미가 없고 **데이터 누수** 원인이 될 수 있다 (4회 7번 `cols_to_drop`).

---

## 5. 이상치 — 박스플롯 판단, IQR로 자르기, 기준값으로 삭제

```python
sns.boxplot(data=df, x='annual_income')    # 수염 밖 점이 있으면 이상치 존재 → True

q1, q3 = df_drop['annual_income'].quantile([0.25, 0.75])
upper = q3 + 1.5 * (q3 - q1)
df_drop['annual_income'] = df_drop['annual_income'].clip(upper=upper)   # 넘는 값을 upper로 "대체"
df_drop['annual_income'].max()                                          # == upper
```

| 지시 | 코드 |
| --- | --- |
| 경계값으로 **대체** (3회) | `clip(upper=upper)` → 행 수 그대로 |
| 기준 초과 행 **삭제** (4회: 80분 초과) | `train_df = train_df[train_df['travel_time'] <= 80]` → 행 수 줄어듦 |

---

## 6. 인코딩 3종 — 언제 무엇을

| 방법 | 쓰는 곳 | 코드 |
| --- | --- | --- |
| `LabelEncoder` | **타깃** 범주 → 0,1,2 (3회 `recommended_theme`) | `le.fit_transform(df['col'])` |
| 사전 매핑 `map` | **순서가 있는** 범주 (4회 `Low<Medium<High<Severe`) | `df['col'].map({'Low':0, 'Medium':1, ...})` |
| `pd.get_dummies` | **순서 없는** 범주 (대륙, 날씨, 요일) | `pd.get_dummies(df, columns=[...], drop_first=True, dtype=int)` |

- `LabelEncoder`는 알파벳 순으로 번호를 매겨서 `High=0, Low=1, Medium=2...`가 된다 → 순서형에는 **직접 사전으로 map**.
- `drop_first=True`: 첫 범주 컬럼을 빼서 다중공선성 방지 (나머지가 다 0이면 첫 범주). 2회 5-1의 "오류"가 바로 이 옵션 누락.
- `dtype=int`: 최신 pandas는 기본이 `True/False` → 0/1 정수로 받고 싶을 때.
- 4회처럼 train/test를 **따로** get_dummies 하면 한쪽에만 있는 범주 때문에 컬럼이 어긋날 수 있다 → 13번에서 `X_test = X_test[X_train.columns]`로 순서를 맞추는 이유.

---

## 7. 분할 · 스케일링 — `stratify`

```python
X = df_final.drop(columns=['recommended_theme'])
y = df_final['recommended_theme']
X_train, X_valid, y_train, y_valid = train_test_split(
    X, y, test_size=0.3, random_state=42, stratify=y)

scaler = StandardScaler()
X_train_scaled = scaler.fit_transform(X_train)   # 학습 + 변환
X_valid_scaled = scaler.transform(X_valid)       # 변환만
X_train_scaled.mean(), X_train_scaled.std()      # ≈ 0, 1
```

- "타깃의 클래스 비율을 유지" = **`stratify=y`** (분류 문제에서만. 회귀인 4회는 안 씀).
- 2회 8-1 오류: `rs.fit_transform(X_valid)` → `rs.transform(X_valid)` (1일차와 같은 누수 패턴, 이번엔 RobustScaler).

---

## 8. 머신러닝 모델 · 평가 지표

```python
dt = DecisionTreeClassifier(max_depth=5, min_samples_split=3, random_state=42).fit(X_train_scaled, y_train)
rf = RandomForestClassifier(max_depth=5, min_samples_split=3, random_state=42).fit(X_train_scaled, y_train)
gb = GradientBoostingClassifier(max_depth=5, learning_rate=0.1, random_state=42).fit(X_train_scaled, y_train)

f1_score(y_valid, rf.predict(X_valid_scaled), average='macro')
print(classification_report(y_valid, y_pred))    # 클래스별 precision / recall / f1 한 번에
```

| 문제 | 지표 | 비고 |
| --- | --- | --- |
| 다중분류 (3회) | `f1_score(..., average='macro')` | `average` 없으면 다중분류에서 에러 (기본이 `'binary'`) |
| 이진분류 (2회) | `f1_score(y, pred)` | 이탈(1)처럼 적은 클래스가 중요할 때 accuracy보다 f1 |
| 회귀 (4회) | RMSE | 아래 함정 참고 |

### 4회 10번 함정 — 빈칸 하나로 RMSE 만들기

```python
from sklearn.metrics import <#10-4>
rmse_lr = <#10-4>(y_val, pred_lr)
```

- `mean_squared_error`를 넣으면 **MSE**가 나온다 (제곱근이 없다).
- 빈칸 하나로 RMSE를 만들려면 **`root_mean_squared_error`** (scikit-learn 1.4+). 옛 버전이면 `np.sqrt(mean_squared_error(...))`.
- 변수 중요도: `pd.DataFrame({'feature': X.columns, 'importance': rf.feature_importances_})` → `sort_values(..., ascending=False).head(10)` → `sns.barplot(x='importance', y='feature', ...)`.

---

## 9. 딥러닝 — 출력층과 손실 함수는 짝으로 외운다

| 문제 | 출력층 | loss | 예측값 후처리 |
| --- | --- | --- | --- |
| 회귀 (4회) | `Dense(1, activation='linear')` | `'mse'` | 그대로 |
| 이진분류 (2회) | `Dense(1, activation='sigmoid')` | `'binary_crossentropy'` | `(p >= 0.5).astype(int)` |
| 다중분류, 타깃 정수 0/1/2 (3회) | `Dense(3, activation='softmax')` | `'sparse_categorical_crossentropy'` | `np.argmax(p, axis=1)` |
| 다중분류, 타깃 원-핫 (`to_categorical`) | `Dense(3, activation='softmax')` | `'categorical_crossentropy'` | `np.argmax(p, axis=1)` |

```python
es = EarlyStopping(monitor='val_loss', patience=5)
mc = ModelCheckpoint(filepath='best_dl_model.keras', monitor='val_loss', save_best_only=True)
dl_model.compile(optimizer='adam', loss='mse')
history = dl_model.fit(X_train_scaled, y_train, epochs=50, batch_size=32,
                       validation_data=(X_val_scaled, y_val), callbacks=[es, mc])
```

- 입력층 `input_shape=(X_train_scaled.shape[1],)` — 피처 개수, **쉼표**가 있어야 튜플.
- 2회 12번: ModelCheckpoint의 `monitor='val_accuracy'`처럼 EarlyStopping과 **다른 지표**를 볼 수도 있다 — 문제 문구를 그대로 따른다.
- 4회 13번: `load_model('best_dl_model.keras')` → `evaluate(X_test_scaled, y_test)`. `compile`에 metrics가 없으면 `evaluate`는 **loss 하나(스칼라)** 를 돌려줘서 `round(final_mse, 4)`가 바로 된다 (metrics가 있으면 리스트).
- 4회 14번: 새 데이터도 **`scaler.transform(new_data)`** 후 `predict`. 학습 때 거친 전처리를 똑같이 거쳐야 한다.

### 2회 14번 — 확률을 0/1로 바꾸기

```python
best_pred = best_model.predict(sample_data)          # shape (n, 1), 값은 확률

result = (best_pred >= 0.5).astype(int)              # ✅ 0.5 이상 → 1
result = ((best_pred >= 0.5) == 1) & ((best_pred < 0.5) == 0)   # 같은 조건을 두 번 쓴 것
```

| | `(best_pred > 0.5).astype(int)` | 두 번째 코드 |
| --- | --- | --- |
| 기준 | 초과 (`>`) | 이상 (`>=`) |
| 정확히 0.5일 때 | 0 | True |
| 타입 | `int` (0/1) | `bool` (True/False) |

- 지시가 "0.5 **이상**이면 1"이면 `>=`.
- Keras `predict` 결과는 보통 `(n, 1)` 2차원 → 1차원이 필요하면 `.flatten()` (값은 같고 **모양만** `(n,)`로 바뀜).

---

## 10. 학습 곡선 해석 (3회 14번)

| 그래프 모양 | 진단 | 대응 |
| --- | --- | --- |
| train ↑ 계속, val 정체·하락 / val_loss 다시 상승 | **과적합** | EarlyStopping, Dropout, 규제, 모델 단순화 |
| train·val 둘 다 낮고 개선 없음 | 과소적합 | 모델 키우기, epoch 늘리기 |
| 둘 다 함께 개선 | 정상 학습 | 유지 |

- 선택지 함정: "과소적합인데 Dropout 추가" → 진단과 대응이 **반대**. Dropout·규제는 과적합 대응책.
- "val accuracy > train accuracy라서 일반화 잘 됨" → Dropout이 학습 때만 켜져서 생기는 흔한 현상일 뿐, 근거로 부족.

---

## 11. 답안 셀 쓰는 법

```python
답안6_2 = .dt.days            # ❌ 실행하면 SyntaxError
답안8_4 = drop_first=True     # ❌ 대입문 안에 또 대입
답안6_2 = '.dt.days'          # ✅ 코드 조각은 문자열로
답안8_4 = 'drop_first=True'
```

- "실행 불필요"라도 **Restart & Run All** 때 에러가 나면 아래 셀이 다 멈춘다 → 코드 조각·함수명은 **따옴표로 감싸는** 습관.
- 숫자 답(`1072`, `2`)과 bool(`True`)은 그대로.

---

## 핵심 정리

| 개념 | 한 줄 요약 |
| --- | --- |
| Shift+Tab 도움말 | 커널이 객체를 알아야 뜬다 → 위 셀 먼저 실행 |
| merge vs concat | 키로 옆에 붙이기 vs 같은 구조 위아래로 쌓기 |
| 조건 필터 | `&`·`\|` + 조건마다 괄호, 여러 값은 `isin` |
| 결측치 오류 정정 | 다시 대입했는지 + mean/median 지시대로인지 |
| 날짜 | `pd.to_datetime` → 차이는 `.dt.days`, 월은 `.dt.month` |
| 이상치 | 대체는 `clip(upper=)`, 삭제는 불리언 인덱싱 |
| 인코딩 | 타깃 LabelEncoder / 순서형 map / 명목형 get_dummies(drop_first, dtype=int) |
| stratify | 분류에서 클래스 비율 유지 = `stratify=y` |
| f1 | 다중분류는 `average='macro'` 필수 |
| RMSE | `mean_squared_error`는 MSE → `root_mean_squared_error` 또는 `np.sqrt` |
| 출력층·loss | 회귀 1·linear·mse / 이진 1·sigmoid·binary_ce / 다중 k·softmax·(sparse_)categorical_ce |
| 확률→라벨 | `(p >= 0.5).astype(int)`, 다중은 `argmax(axis=1)` |
| 학습 곡선 | train↑ val↓ = 과적합 → EarlyStopping |
| 답안 셀 | 코드 조각은 문자열로 |

> **오늘의 핵심:** 문제 유형(회귀/이진/다중)을 1번에서 정하면 stratify·지표·출력층·loss·후처리가 전부 따라 정해진다 — 그 짝을 표 하나로 외워 두자.
