# AICE Associate 대비 3일차 — 제5·6회 실전모의고사, 공식 샘플문항(분류·회귀)

> 2026-12-17 · 5회(축구 유망주, 이진분류), 6회(생체신호 행동, 6클래스 다중분류), 공식 샘플문항 2세트(와인 등급 분류 / 운행시간 회귀)를 풀었다. 문자열 정제, `feature_importances_`, GridSearchCV, `inverse_transform`, Dense 파라미터 수 계산, Jupyter 환경 문제까지 정리

---

## 0. 오늘 푼 세트 한눈에

| 세트 | 타깃 | 유형 | 출력층 · loss | 지표 |
| --- | --- | --- | --- | --- |
| 5회 축구 유망주 | `Prospect` (0/1) | 이진분류 | `Dense(1, sigmoid)` · `binary_crossentropy` | accuracy |
| 6회 생체신호 행동 | `activity` (6종) | 다중분류 | `Dense(6, softmax)` · `sparse_categorical_crossentropy` | f1 `average='weighted'` |
| 샘플 분류 (와인) | `Grade` (2종) | 이진분류 | `Dense(2, sigmoid)` + `to_categorical` · `binary_crossentropy` | accuracy |
| 샘플 회귀 (운행) | `Time_Driving` | 회귀 | `Dense(1, linear)` · `mean_squared_error` | MAE |

- 2일차에 정리한 "유형 → 출력층·loss 짝"이 네 세트 모두에 그대로 들어맞았다.

---

## 1. 탐색 — 그래프 종류 고르기

```python
df.describe()                                         # 5회 1번: 평균 나이 → 18.65
sns.countplot(data=df, x='Prospect')                  # 타깃 개수 → 0/1 두 개면 분류
df_4 = df.corr(numeric_only=True)                     # 문자열 컬럼은 빼고 상관계수
sns.heatmap(data=df_4, cmap='coolwarm', annot=True, fmt='.2f')
sns.histplot(data=df, x='tBodyAcc-std()-X', hue='activity', kde=True)   # 6회 4번
sns.jointplot(data=df, x='Time_Driving', y='Speed_Per_Hour')            # 샘플 회귀 4번
```

| 보고 싶은 것 | 그래프 |
| --- | --- |
| 범주별 개수 | `countplot` |
| 숫자 하나의 분포 (범주별 겹쳐 보기) | `histplot(hue=..., kde=True)` |
| 이상치 / 범주별 분포 비교 | `boxplot(x='범주', y='숫자')` |
| 두 숫자의 관계 + 각각의 분포 | `jointplot` |
| 피처끼리 상관 | `heatmap(df.corr(numeric_only=True))` |

- `corr()`은 최신 pandas에서 문자열 컬럼이 있으면 에러 → **`numeric_only=True`**.
- 6회 3번처럼 "STANDING일 때의 이상치"는 **먼저 필터링** 후 boxplot: `df[df['activity'] == 'STANDING']`.

### 그래프 여러 개 — `subplots` (샘플 분류 3번)

```python
fig, axes = plt.subplots(nrows=1, ncols=2, figsize=(15, 6))
sns.countplot(data=data, x='E_FE_wine_kind', ax=axes[0])          # 왼쪽 칸
sns.histplot(data=data, x='FE_points_winery', hue='Grade', ax=axes[1])
plt.setp(axes[0].get_xticklabels(), rotation=45, ha='right')      # x축 글자 45° 기울이기
axes[0].set_title('Wine Count')
```

- seaborn 함수에 **`ax=axes[i]`** 를 넘겨야 그 칸에 그려진다. 제목은 `plt.title`이 아니라 **`axes[i].set_title`**.

---

## 2. 파생변수 · 그룹 비교 (5회 5번)

```python
df['BMI'] = df['Weight'] / ((df['Height'] / 100) ** 2)    # 키는 cm → m로 바꿔서 제곱
df.groupby('Prospect')['BMI'].mean()                      # 그룹별 평균 비교
```

- BMI = 몸무게(kg) / 키(m)². 키가 cm라면 **`/100`** 을 빼먹지 않기.

---

## 3. 문자열 → 숫자 정제 (5회 6번)

```python
drop_df = df.drop(columns=cols_to_drop)
drop_df['Weekly_Wage'] = (drop_df['Weekly_Wage']
                          .str.replace('€', '')
                          .str.replace(',', '')
                          .astype(float))
```

- `'€12,500'` 같은 값은 **object(문자열)** → 기호를 지우고 `astype(float)`.
- `.str.replace`는 **이어서 쓸 때마다 `.str`** 을 다시 붙인다 (`replace(...).replace(...)`가 아니라 `.str.replace(...).str.replace(...)`).
- 빈칸 답: `drop` / `replace` / `astype`.

---

## 4. 결측치 · 이상치 — 또 나온 "다시 대입" 함정

```python
# 5회 7-1 오류 정정
drop_df['Vision'].fillna(drop_df['Vision'].median())                        # ❌ 결과를 버림
drop_df['Vision'] = drop_df['Vision'].fillna(drop_df['Vision'].median())    # ✅ → 남은 결측치 0개

# 6회 5번 — 여러 컬럼을 반복문으로
for col in nan_cols:
    df[col] = df[col].fillna(df[col].median())
df.isnull().sum().sum()        # 컬럼별 합 → 전체 합 (sum 두 번)
```

### IQR 이상치 — "삭제"는 두 가지 쓰는 법

```python
Q1, Q3 = df[c].quantile(0.25), df[c].quantile(0.75)
IQR = Q3 - Q1
lower, upper = Q1 - 1.5 * IQR, Q3 + 1.5 * IQR

# 6회 6번: 정상 범위만 "남기기" — 양쪽 다 만족 → &
df = df[(df[c] >= lower) & (df[c] <= upper)]                 # → 7990행

# 샘플 분류 5번: 이상치 행의 index를 "지우기" — 둘 중 하나라도 → |
data_temp = data.drop(data[(data[c] > upper) | (data[c] < lower)].index, axis=0)
data_temp.reset_index(drop=True, inplace=True)               # 0,1,2... 번호 다시 매기기
```

| 방법 | 조건 연결 | 부등호 |
| --- | --- | --- |
| 남길 행 고르기 | `&` (둘 다) | `>=`, `<=` |
| 지울 행 고르기 | `\|` (하나라도) | `>`, `<` |

- 같은 결과지만 **조건을 뒤집으면 `&` ↔ `|`, 부등호 방향도 같이 뒤집힌다** (드모르간).
- `reset_index(drop=True)`: 기존 index를 컬럼으로 남기지 않고 버린다.

### 범주 합치기 — `.loc` + `isin` (샘플 분류 7번)

```python
data_na.loc[data_na['E_FE_wine_kind'].isin(['white|sparkling']), ['E_FE_wine_kind']] = 'white'
```

- `.loc[행 조건, 열] = 값` 으로 조건에 맞는 칸만 덮어쓴다. 여러 값 중 하나면 `isin`.

---

## 5. 인코딩 · 분할 · 스케일링

```python
encoding_df = pd.get_dummies(data=drop_df, columns=['Position', 'Preferred_Foot'], drop_first=True)
encoding_df.shape                  # 5회 8-2: 컬럼 23개 (타깃 포함)

X = encoding_df.drop('Prospect', axis=1)     # = drop(columns='Prospect')
y = encoding_df['Prospect']
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, stratify=y, random_state=42)
```

- 회귀(샘플 회귀 8번)는 `stratify` 없이 분할 — 연속값은 클래스 비율이 없다.
- 스케일러는 문제마다 다르다: 5회 `StandardScaler`, 6회·샘플 회귀 `RobustScaler`. 어느 쪽이든 **train은 `fit_transform`, valid/test는 `transform`**.

### `drop`에 `axis=1`이 꼭 필요한 이유

- `drop()`의 기본값은 **`axis=0` = 행 삭제**. `df.drop('travel_time')`은 이름이 `'travel_time'`인 **행**을 찾다가 `KeyError`.
- "빼도 결과가 같아 보였다" → 셀은 에러가 났는데 **예전에 만든 `X`가 메모리에 남아 있었던 것**. 커널 재시작 후 다시 돌리면 드러난다.
- 헷갈리면 **`drop(columns='컬럼명')`** — axis를 신경 쓸 필요가 없다.

---

## 6. LabelEncoder — `classes_`와 `inverse_transform` (6회 7·14번)

```python
le = LabelEncoder()
df['activity'] = le.fit_transform(df['activity'])
le.classes_          # ['LAYING', 'SITTING', 'STANDING', 'WALKING', ...] ← 0,1,2...의 원래 이름 (알파벳순)

# 14번: 예측 확률 → 번호 → 원래 이름
best_pred = best_model.predict(new_data)       # (1, 6) 확률
high_idx = np.argmax(best_pred, axis=1)        # 가장 큰 확률의 번호
le.inverse_transform(high_idx)                 # → ['LAYING']
```

- 번호로 바꿨으면 **같은 `le` 객체로 되돌린다**. 그래서 인코더를 변수로 남겨 둬야 한다.

---

## 7. 머신러닝 — 학습된 속성은 밑줄 `_`로 끝난다

### 5회 11-1 오류 정정 (변수 중요도)

```python
fi_df = pd.DataFrame({'Feature': X.columns,
                      'Importance': rf_model.feature_importances})       # ❌ AttributeError
fi_df = fi_df.sort_values(by='Importance', ascending=True).head()        # ❌ 오름차순·5개

fi_df = pd.DataFrame({'Feature': X.columns,
                      'Importance': rf_model.feature_importances_})      # ✅
fi_df = fi_df.sort_values(by='Importance', ascending=False).head(10)     # ✅ 상위 10개
```

- 오류 3개: **`_` 누락**, **정렬 방향**, **개수** — 지시문의 "상위 10건"과 코드를 하나씩 대조.
- scikit-learn 규칙: `fit` 후에 생기는 값은 이름 끝에 `_` → `feature_importances_`, `classes_`, `best_estimator_`, `best_params_`.

### GridSearchCV (샘플 분류 10번)

```python
param_grid_rf = {'n_estimators': [100, 200, 500],
                 'max_depth': [5, 10, 20],
                 'min_samples_split': [2, 5, 10]}
gs_rf = GridSearchCV(estimator=rf, param_grid=param_grid_rf, cv=3, scoring='accuracy', n_jobs=-1)
gs_rf.fit(X_train, y_train)
gs_rf.best_estimator_            # 가장 좋은 조합으로 다시 학습된 모델 → n_estimators=500
gs_rf.best_estimator_.predict(X_valid)
```

- 학습 횟수 = **조합 수 × cv** → RF는 3×3×3 = 27조합 × 3 = **81번** (+ 최종 refit 1번). DT는 4×4×3 = 48번.
- `n_jobs=-1` = CPU 코어 전부 사용. 실행이 오래 걸린 건 서버가 여러 개라서가 아니라 **이 학습이 코어 8개를 다 쓰고 있어서**였다.

### 평가 지표

| 문제 | 코드 | 좋은 쪽 |
| --- | --- | --- |
| 6회 다중분류 | `f1_score(y_test, pred, average='weighted')` | 클수록 |
| 샘플 회귀 | `mean_absolute_error(y_valid, pred)` | **작을수록** |

- `average='weighted'`: 클래스별 f1을 **샘플 수로 가중 평균** (`'macro'`는 단순 평균).
- MAE·MSE·RMSE는 오차라서 **작은 모델이 더 좋은 모델** (샘플 회귀 12번 → RandomForest).

---

## 8. 딥러닝

### 파라미터 수 계산 (5회 12-2 → 1409)

입력 피처 22개, `Dense(32) → Dense(16) → Dense(8) → Dense(1)`:

| 층 | 계산 (입력 × 출력 + bias) | 파라미터 |
| --- | --- | --- |
| Dense(32) | 22 × 32 + 32 | 736 |
| Dense(16) | 32 × 16 + 16 | 528 |
| Dense(8) | 16 × 8 + 8 | 136 |
| Dense(1) | 8 × 1 + 1 | 9 |
| **합계** | | **1409** |

- `summary()` 없이도 손으로 검산 가능. Dropout은 파라미터가 **0**.

### 다중분류 모델 (6회 12번)

```python
dl_model = Sequential()
dl_model.add(Dense(32, activation='relu', input_shape=(X_train_scaled.shape[1],)))
dl_model.add(Dropout(0.3))           # 30% 노드를 학습 때만 끔 → 과적합 방지
dl_model.add(Dense(16, activation='relu'))
dl_model.add(Dropout(0.2))
dl_model.add(Dense(8, activation='relu'))
dl_model.add(Dense(6, activation='softmax'))       # 클래스 6개
dl_model.compile(optimizer='adam', loss='sparse_categorical_crossentropy', metrics=['accuracy'])
```

### 샘플 분류 13번 — `Dense(2, sigmoid)` + 원-핫

```python
y_train = to_categorical(le.fit_transform(y_train))      # 0/1 → [1,0]/[0,1]
model = Sequential([Dense(128, activation='relu', input_dim=X_train.shape[1]),
                    Dropout(0.3), Dense(64, activation='relu'), Dense(32, activation='relu'),
                    Dense(2, activation='sigmoid')])
model.compile(optimizer='adam', loss='binary_crossentropy', metrics=['accuracy'])
```

- 공식 정답이 이 조합이다. 교과서 짝(`Dense(2, softmax)` + `categorical_crossentropy`)과는 다르지만, **문제에 주어진 대로** 쓴다.
- `input_dim=n`과 `input_shape=(n,)`은 같은 뜻.

### 회귀 모델 — history 키 이름 (샘플 회귀 13·14번)

```python
model.compile(optimizer='adam', loss='mean_squared_error', metrics=['mse'])
plt.plot(history.history['mse'])
plt.plot(history.history['val_mse'])          # metrics 이름 앞에 val_
plt.legend(['mse', 'val_mse'])                 # label 대신 리스트로 범례 지정
```

- `history.history`의 키는 **`loss`, `val_loss` + compile에 넣은 metrics 이름과 그 `val_` 버전**.
- 샘플 분류 14번에서 `hisory` 오타로 `NameError` — 그래프 코드도 실행해서 확인.

### 5회 14번 — 예측 하나 꺼내기

```python
pred = loaded_model.predict(new_player)    # shape (1, 1)
pred[0][0]                                 # 첫 행 첫 칸 → 확률 하나
round(pred[0][0])                          # 0.5 이상이면 1 → 유망주
```

---

## 9. 답안 셀 다시 점검

```python
답안12_1 = Dropout(0.3)        # ⚠️ import 후라 에러는 안 나지만 "객체"가 들어감
답안12_3 = ModelCheckpoint     # ⚠️ 클래스 자체
답안13_3 = binary_crossentropy # ❌ NameError (정의된 적 없는 이름)
답안5_2 = 유망주               # ❌ NameError

답안13_3 = 'binary_crossentropy'   # ✅ 코드 조각·이름은 문자열로
답안5_2 = '유망주'
```

- 2일차에 정한 규칙(코드 조각은 따옴표) 재확인. 샘플문항 공식 답안도 전부 `'get_dummies'`, `'RandomForest'`처럼 **문자열**이다.

---

## 10. Jupyter 환경에서 막혔던 것들

| 증상 | 원인 | 해결 |
| --- | --- | --- |
| `ModuleNotFoundError: pandas` | 노트북이 PC 기본 Python 3.12로 실행 (거기엔 pandas 없음) | 커널을 AICE `.venv` 커널로 선택 |
| Tab 눌러야만 자동완성 | 기본 Python에서 `jupyter notebook`을 켜서 jupyterlab-lsp 확장이 붙음 (`continuousHinting` 기본 꺼짐) | `.venv`에서 Jupyter 실행, 또는 LSP 설정에서 켜기 |
| 긴 줄에 빨간 밑줄 | 에러 아님, **PEP 8 `E501 line too long`** (79자 초과) 스타일 경고 | 줄 나누기 또는 pycodestyle 끄기 |
| `FileNotFoundError` | 파일명 오타 (`train_driving_record.csv` ← `bus_` 누락) | 파일명 정확히 |
| 그래프 글자가 전부 사라짐 | 폰트 셀이 굴림(`gulim.ttc`)을 지정 → 현재 matplotlib에서 글자가 안 그려짐 | `mpl.rc('font', family='Malgun Gothic')` |
| `KeyError` (이미 지운 컬럼) | drop 셀을 **두 번** 실행 | 데이터 불러오는 셀부터 다시 |

- **커널 ≠ Jupyter 서버**: 커널을 `.venv`로 고르면 activate 안 해도 코드는 `.venv`에서 돈다. 다만 자동완성 같은 편집기 기능은 **Jupyter를 어느 환경에서 켰는지**에 따라 달라진다.
- 노트북 안에서 패키지를 깔 땐 `%pip install ...` — 지금 커널 환경에 설치된다.
- Git Bash에서 `.venv` 자동완성이 안 되면: 점(`.`)부터 입력해야 숨김 폴더가 후보에 뜬다 (`source .v<Tab>`).

### `or` vs `|` 다시 한 번

```python
cond = (A & B) or (A & C)           # ❌ ValueError: The truth value of a Series is ambiguous
cond = (A & B) | (A & C)            # ✅
cond = A & df['day'].isin(['Saturday', 'Sunday'])   # ✅ 더 짧게
```

- 조건 결과는 True/False가 **여러 개 든 Series**라서, 값 하나만 다루는 `or`/`and`는 "전체가 참이냐"를 정할 수 없다 → 원소별 연산자 `|`/`&`.

---

## 핵심 정리

| 개념 | 한 줄 요약 |
| --- | --- |
| 그래프 선택 | 개수 countplot / 분포 histplot / 이상치 boxplot / 두 변수 jointplot / 상관 heatmap |
| subplots | `ax=axes[i]`로 칸 지정, 제목은 `axes[i].set_title` |
| 문자열 정제 | `.str.replace(...).str.replace(...).astype(float)` |
| 결측치 | 다시 대입! 전체 개수는 `isnull().sum().sum()` |
| IQR 삭제 | 남기기는 `&`+`>=,<=`, 지우기는 `\|`+`>,<` + `reset_index(drop=True)` |
| `drop` | 기본은 행(axis=0) → 열은 `axis=1` 또는 `columns=` |
| 학습된 속성 | `_`로 끝남: `feature_importances_`, `classes_`, `best_estimator_` |
| GridSearchCV | 학습 횟수 = 조합 수 × cv, `n_jobs=-1`은 코어 전부 |
| f1 weighted | 클래스별 f1을 샘플 수로 가중 평균 |
| 회귀 지표 | MAE·MSE는 작을수록 좋다 |
| 파라미터 수 | 입력 × 출력 + 출력(bias), Dropout은 0 |
| inverse_transform | `argmax` → `le.inverse_transform` → 원래 클래스 이름 |
| history 키 | `loss`, `val_loss` + metrics 이름, `val_` + metrics 이름 |
| 환경 | 커널은 `.venv`, Jupyter도 `.venv`에서 켜야 자동완성 정상 |

> **오늘의 핵심:** 오류 정정 문제는 "지시문의 단어 ↔ 코드" 대조 게임이다 — 다시 대입했나, `_`가 붙었나, 오름/내림차순·개수·mean/median이 지시대로인가를 하나씩 체크하자.
