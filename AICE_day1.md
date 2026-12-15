# AICE Associate 대비 — 종합 문제(Titanic) + 제1회 실전모의고사(중고차 가격 예측)에서 헷갈린 것들

> 2026-12-15 · 문제 노트북을 풀면서 막힌 지점 정리: 시각화 해석, 결측치·drop, 스케일러, 분류/회귀 구분, predict, 변수 중요도, history.history

---

## 0. 실습 환경 — 가상환경 + Jupyter 커널

노트북이 `ModuleNotFoundError: No module named 'pandas'`로 실행되지 않았다. 패키지를 PC 전체(로컬)에 바로 깔지, 가상환경에 깔지 고민했다.

| | 로컬(전역) 설치 | 가상환경(`.venv`) |
| --- | --- | --- |
| 충돌 | tensorflow가 numpy 버전을 까다롭게 따짐 → 다른 프로젝트와 충돌 위험 | 폴더별로 분리 |
| 망가졌을 때 | 되돌리기 어려움 | 폴더 지우고 다시 만들면 끝 |

```bash
python -m venv .venv
.venv\Scripts\activate
pip install pandas numpy matplotlib seaborn scikit-learn xgboost lightgbm tensorflow openpyxl ipykernel
python -m ipykernel install --user --name aice     # VS Code에서 고를 수 있는 커널로 등록
```

- `.venv`를 **상위 폴더(AICE Associate)** 에 하나 만들어 1~6회 모의고사가 같이 쓰게 했다.
- 2회 데이터가 `.xlsx`라서 `openpyxl`도 같이 설치.
- 노트북 오른쪽 위 커널 선택에서 `.venv` / `aice` 커널을 골라야 실제로 그 환경에서 돈다.
- 폴더 이름에 `[실습 파일]`처럼 대괄호가 있으면 PowerShell이 와일드카드로 해석한다 → `-LiteralPath` 사용.

---

## 1. 시각화 문제

### countplot — `y` vs `hue`

| | `y` (또는 `x`) | `hue` |
| --- | --- | --- |
| 역할 | 어떤 범주를 셀지 (축에 배치) | 각 막대를 다시 색으로 나누는 기준 |
| 결과 | 범주마다 막대 1개 | 범주마다 hue 값 개수만큼 막대 |
| 표시 위치 | 축 눈금 | 범례(legend) |

```python
sns.countplot(data=df, x='embark_town', hue='sex')    # 세로 막대
sns.countplot(data=df, y='Contract', hue='Churn')     # 가로 막대
```

- `y`의 짝은 `hue`가 아니라 **`x`** 다. `x`는 세로 막대, `y`는 가로 막대. countplot은 개수를 자동으로 세므로 **둘 중 하나만** 지정.
- 문제 문구 읽는 법: "A의 분포/개수" → `x='A'`, "A별로 B에 따라 비교" → `x='A', hue='B'`.

### 축 이름이 안 나올 때

```python
sns.countplot(x=df['embark_town'].values)            # ❌ .values → 컬럼명이 사라져 축 제목 없음
sns.countplot(data=df, x='embark_town', hue='sex')   # ✅ 컬럼명이 축 제목으로
```

- 눈금 글자까지 안 보이면 **어두운 테마에 검은 글씨가 묻힌 것** → `plt.rcParams['figure.facecolor'] = 'white'`.

### boxplot에는 평균이 없다

```
   ─┬─   ← 수염 끝 (Q3 + 1.5×IQR 안의 최댓값)
  ┌─┴─┐  ← Q3 (75%)
  │───│  ← 중앙값(median)  ← 평균 아님!
  └─┬─┘  ← Q1 (25%)
   ─┴─
    ◇    ← 이상치
```

- "남성의 **평균** 나이가 더 높다" 같은 선택지는 boxplot만으로 판단할 수 없음 → **옳지 않은 해석**으로 고르는 함정.
- 평균을 보고 싶으면 `sns.boxplot(..., showmeans=True)`.

### 문제에 방법 지정이 없으면?

| 문제 문구 | 대응 |
| --- | --- |
| "groupby를 사용하여", "seaborn을 활용하고" | 지정된 방법을 **반드시** 사용 (다른 방법은 감점 가능) |
| 방법 언급 없음 | 결과와 답안 변수명만 맞으면 됨 |
| "그래프를 보고 해석" | 그래프 + 답안 변수는 필수, groupby 같은 검산 코드는 선택 |

정답 노트북의 groupby는 막대 높이가 비슷할 때 **숫자로 검산**하려는 용도였다.

---

## 2. 결측치 처리

### 범주형 결측치 → `mode()[0]`

```python
embark_cols = [col for col in df_temp.columns if 'embark' in col]
for col in embark_cols:
    df_temp[col] = df_temp[col].fillna(df_temp[col].mode()[0])
```

- 문자열 범주형은 평균·중앙값을 못 구한다 → **최빈값(mode)**.
- `mode()`는 동점이 있을 수 있어서 값 하나가 아니라 **Series**를 돌려준다. Series를 `fillna`에 넣으면 인덱스끼리 맞춰 채워서 0번 행만 채워진다 → `[0]`으로 값만 꺼낸다.
- 컬럼마다 최빈값이 다르므로(`'S'`, `'Southampton'`) for문 안에서 매번 계산.

### `dropna(subset=)` vs `drop(columns=)`

| 코드 | 동작 |
| --- | --- |
| `df.dropna(subset=['prev_owners'])` | `prev_owners`가 NaN인 **행** 삭제 (컬럼은 그대로) |
| `df.dropna(columns=['prev_owners'])` | ❌ `TypeError` — dropna에는 `columns` 인자가 없음 |
| `df.drop(columns=['prev_owners'])` | 그 **컬럼 자체**를 삭제 |
| `df.dropna(axis=1)` | NaN이 하나라도 있는 컬럼을 모두 삭제 |

- 결측치가 조금 → `dropna(subset=...)`로 행만 제거 / 결측치가 너무 많아 못 쓰는 컬럼 → `drop(columns=...)`.

### 제1회 5-1 정답 — 결과를 **다시 대입**해야 반영된다

```python
df_temp = df.copy()
m_val = df_temp['engine_size'].median()
df_temp['engine_size'] = df_temp['engine_size'].fillna(m_val)                 # 다시 대입!
df_temp[['repair_cost', 'option_count']] = df_temp[['repair_cost', 'option_count']].fillna(0)
df_na = df_temp.dropna(subset=['prev_owners'])
```

```python
df_temp['engine_size'].fillna(m_val)   # ❌ 결과가 저장되지 않음
```

---

## 3. `drop`과 `axis`

```python
X = df_encoded.drop(columns=['price', 'car_id'])            # 권장
X = df_encoded.drop(labels=['price', 'car_id'], axis=1)     # 같은 결과
X = df_encoded.drop(['price', 'car_id'], axis=1)            # 옛 예제에 흔한 형태
```

| | `columns=` | `labels=` + `axis=1` |
| --- | --- | --- |
| axis 필요? | 필요 없음 (`axis`를 줘도 **무시**) | **꼭 필요** — 빼면 기본 `axis=0`이라 행에서 찾다가 `KeyError` |
| 읽기 | 열을 지운다는 뜻이 바로 보임 | axis를 보고 판단 |

- `columns=['a'], axis=1`도 에러는 없지만 군더더기. 진짜 에러는 `labels=`와 `columns=`를 **같이** 쓸 때 (`ValueError`).
- `drop`은 원본을 안 바꾼다 → `df = df.drop(...)` 또는 `inplace=True`.
- 시험에서는 axis 빠뜨리는 실수를 막는 **`columns=` 방식이 안전**.

---

## 4. 스케일링 — fit은 train에서만, 객체는 변수에 저장

```python
scaler = RobustScaler()
x_train = scaler.fit_transform(X_train)   # train으로 기준(중앙값·IQR) 학습 + 변환
x_valid = scaler.transform(X_valid)       # 같은 기준으로 변환만
```

```python
x_train = RobustScaler().fit_transform(X_train)   # 객체 A: 학습하고 사라짐
x_valid = RobustScaler().transform(X_valid)       # 객체 B: 학습한 적 없음 → NotFittedError
```

### 제1회 8-1 — 일부러 넣어 둔 오류 3개

| 원래 코드 | 수정 | 이유 |
| --- | --- | --- |
| `test_size=0.7` | `test_size=0.3` | 70:30이면 **테스트**가 30% |
| `scaler.transform(X_train)` | `scaler.fit_transform(X_train)` | fit 없이 transform → `NotFittedError` |
| `scaler.fit_transform(X_test)` | `scaler.transform(X_test)` | test로 fit하면 **데이터 누수** |

### 8-2에서 평균이 `nan`으로 나온 이유

- 8-1 문제가 아니라 **앞(5-1)의 결측치 처리가 반영 안 돼서** X에 NaN이 남아 있었다.
- `StandardScaler`는 NaN이 있어도 에러 없이 통과시킨다 → 배열 평균이 `nan`, `round(nan)`은 에러.
- 고친 뒤에는 **뒤 셀들을 순서대로 다시 실행**해야 한다(안 그러면 옛 `X`가 남음). 확실하게는 *Restart & Run All*.
- 표준화가 잘 되면 `round(X_train_scaled.mean())` → `0` (`-0.0`도 0).

---

## 5. 분류냐 회귀냐 — 문제만 보고 판단하기

| 확인할 것 | 분류 (Classifier) | 회귀 (Regressor) |
| --- | --- | --- |
| 예측 대상(y) | 범주: 생존 여부, 등급, 성별 | 연속된 숫자: 요금, 가격, 나이 |
| 평가 지표 | accuracy, precision, recall, f1 | rmse, mse, mae, r2 |
| 딥러닝 출력층 | sigmoid / softmax | activation 없음(linear) |
| 딥러닝 loss | binary/categorical_crossentropy | mse |

- Titanic 11번: **fare(요금)** 예측 + 12번 평가 지표가 **RMSE** → 회귀 → `DecisionTreeRegressor`, `RandomForestRegressor`, `XGBRegressor`, `LGBMRegressor`.
- "분류와 회귀에 모두 쓰일 수 있다"는 문장은 헷갈리게 하려는 것. **y가 무엇인지 + 어떤 지표로 평가하는지**만 본다.
- 확인 코드: `df['fare'].nunique()`가 크고 소수점이면 회귀.

---

## 6. `predict()`에는 X를 넣는다

```
X (feature) ──▶ [모델] ──▶ y (예측값)
```

```python
y_pred_dt = dt.predict(x_valid)                               # 입력 X → 예측 y
dt_rmse = np.sqrt(mean_squared_error(y_valid, y_pred_dt))     # 정답 y와 비교해 채점
```

- "y를 예측한다" = X를 넣어 모델이 y를 계산하게 한다. 정답 `y_valid`는 **채점할 때만** 쓴다.
- 대문자 `X_valid`(스케일 전)가 아니라 소문자 `x_valid`(스케일 후)를 넣는 이유: 모델을 스케일된 `x_train`으로 학습했으니까.

---

## 7. 변수 중요도 — 가장 좋은 모델의 `feature_importances_`

```python
rmses  = {'decisiontree': dt_rmse, 'randomforest': rf_rmse, 'xgboost': xgb_rmse, 'lightgbm': lgbm_rmse}
models = {'decisiontree': dt, 'randomforest': rf, 'xgboost': xgb, 'lightgbm': lgbm}
best_model = models[min(rmses, key=rmses.get)]      # RMSE는 작을수록 좋다

fi = pd.Series(best_model.feature_importances_, index=X_train.columns).sort_values(ascending=False)
답안12_1 = fi.idxmax()                              # 숫자가 아니라 컬럼명 문자열
```

- 모델은 numpy 배열(`x_train`)로 학습해서 컬럼명이 없다 → 이름은 **`X_train.columns`** 에서 붙인다.
- LightGBM 중요도는 기본이 분할 횟수(split)라 정수로 나오지만, 최댓값 고르는 법은 같다.

---

## 8. 딥러닝 — `history.history`

```python
history = model.fit(x_train, y_train, epochs=50, batch_size=128,
                    validation_data=(x_valid, y_valid),
                    callbacks=[estop, cpoint])        # cpoint = ModelCheckpoint('best_model.keras', ...)
```

| 부분 | 정체 |
| --- | --- |
| 앞의 `history` | 13번에서 **내가 붙인 변수명** (`hist`로 하면 `hist.history`) |
| 뒤의 `.history` | Keras `History` 객체의 속성 (바꿀 수 없음) — epoch별 지표 dict |

```python
history.history.keys()   # dict_keys(['loss', 'mse', 'val_loss', 'val_mse'])

plt.plot(history.history['mse'], label='mse')
plt.plot(history.history['val_mse'], label='val_mse')
plt.xlabel('Epochs'); plt.ylabel('MSE'); plt.legend(); plt.show()
```

- 키 이름은 `compile(metrics=['mse'])`와 `validation_data`에서 정해진다. 검증 지표는 앞에 `val_`.
- 외웠는데 기억 안 날 때: `type(history)` → `dir(history)` / Tab 자동완성 → `history.history.keys()` → `model.fit?`의 Returns 항목.
- `ModelCheckpoint`가 val 성능이 가장 좋을 때 `best_model.keras`를 덮어써서, 학습을 돌릴 때마다 이 파일이 갱신된다.

---

## 핵심 정리

| 개념 | 한 줄 요약 |
| --- | --- |
| 가상환경 | tensorflow 버전 충돌 방지, `.venv` 하나를 여러 모의고사가 공유 + 커널 등록 |
| countplot | `x`/`y`는 셀 범주(하나만), `hue`는 색으로 세분화 |
| boxplot | 상자 가운데 선은 **중앙값**, 평균은 안 보인다 |
| 범주형 결측치 | `fillna(df[col].mode()[0])` — `[0]`으로 값만 |
| dropna vs drop | `dropna(subset=)`은 행 삭제, `drop(columns=)`은 열 삭제, `dropna(columns=)`는 에러 |
| drop의 axis | `columns=`면 axis 불필요, `labels=`면 `axis=1` 필수 |
| 스케일러 | 객체를 변수에 저장, train에만 fit, valid/test는 transform |
| nan 평균 | 앞 셀 결측치 처리 미반영 → 다시 대입 + 뒤 셀 재실행 |
| 분류/회귀 | y의 종류 + 평가 지표로 판단 |
| predict | X를 넣고, 정답 y는 채점에만 |
| 변수 중요도 | `pd.Series(feature_importances_, index=X_train.columns).idxmax()` |
| history.history | 변수명 + Keras 속성, `keys()`로 확인 |

> **오늘의 핵심:** 시험 코드는 "어떤 객체가 무엇을 돌려주는지"(mode→Series, fit→History, fillna→새 결과)를 알면 외우지 않아도 풀린다 — 결과를 변수에 다시 담았는지부터 확인하자.
