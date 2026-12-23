---
title: 5. Visualization
---

# 5. Visualization

<div class="run" data-src="./" data-w="1240" data-h="760" data-title="HW5 스케치" data-auto></div>

[스케치 크게 보기](./) · [원본 설명서 (PDF)](HW5_description.pdf) · [처음으로](../)

## 무엇을 했나

예전에 태양광 발전량 예측 프로젝트에서 LightGBM을 썼다. LightGBM은 결정 트리를 여러 개 이어 붙이는 boosting 모델이다.
그때는 결과 숫자만 봤는데, 모델이 데이터를 실제로 어떻게 나누는지 눈으로 보고 싶어서 이걸 시각화했다.

## 어떻게 만들었나

- 데이터: NOAA 날씨 데이터 5만 행 (`tools/prepare_data.py`로 미리 정리했다)
- 실제 모델은 노드가 121만 개쯤 되는데, 그대로 그리면 아무것도 안 보여서 노드 7개짜리 트리로 줄였다.
- 트리는 태양 고도, 구름 양, 낮은 구름 순서로 데이터를 나눈다.
- 점 하나가 날씨 기록 하나다. 점이 위에서 떨어지면서 갈림길마다 조건에 따라 왼쪽, 오른쪽으로 갈라지고, 바닥에 닿으면 쌓인다.

## 조작

키보드는 캔버스를 한 번 클릭한 다음에 먹는다.

- R: 처음부터 다시

## 파일

- `sketch.js`, `tree.js`, `drop.js`: 스케치 코드
- `data/`: 정리한 날씨 데이터
- `fonts/`: 고운바탕 (OFL)
- `HW5_description.pdf`: 과제 설명서
