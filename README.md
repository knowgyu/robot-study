# 매니퓰레이터 공학 · 로봇 실습

순기구학에서 시작해 6축 로봇팔로 물체를 집어 옮기고, 부품을 누르고 끼운 뒤, 시연으로 배우는 정책과 VLA까지 다루는 한국어 강의입니다. 15개 단원의 강의 59장과 단원 실습 15장, 총 74개 화면에서 관절각·토크·센서 조건을 바꾸고 측정 기록을 해석합니다.

## 바로 시작하기

**[웹에서 바로 열기](https://knowgyu.github.io/robot-study/)**를 누릅니다. 인터넷 없이 보려면 [robot-lab-preview.html](robot-lab-preview.html)을 내려받아 Chrome에서 엽니다. 수식 글꼴과 실험 데이터가 포함된 단일 HTML입니다. FHD에서는 강의 한 장이 창에 맞게 들어갑니다. 4K에서는 강의와 실습이 화면 가운데에 최대 QHD(2560 × 1440픽셀) 크기로 표시됩니다.

- **첫 화면은 강의 지도**입니다. 카메라에서 관절 토크까지 신호가 지나가는 순서로 단원을 놓았습니다. 다시 열면 마지막에 본 장부터 이어서 볼 수 있습니다. [강의 지도](output/playwright/course-map-fhd.png)
- **1단원에서는** 링크 회전각 θ를 0°로 두고 원점의 x 좌표만 옮겨 보세요. 링크에서 잰 좌표 ¹p와 베이스에서 잰 좌표 ⁰p 중 어느 쪽이 바뀌나요?
- **이동할 때는** ← → 키 또는 아래의 이전·다음을 씁니다. 오른쪽 위 강의 목차에서 원하는 장으로 바로 갈 수 있습니다.
- **시간을 비교할 때는** 재생 중 잠시 멈추거나 시각을 직접 입력하고 Enter를 누릅니다. 픽앤플레이스에서는 부착·우회·해제 시점으로도 바로 이동합니다.

화면 예시입니다. [어긋난 구멍에 끼우기](output/playwright/course-contact-fhd.png) · [청크 이음매와 추론 지연](output/playwright/course-vla-fhd.png) · [FHD 베이스 회전](output/playwright/course-fk-fhd.png) · [4K 픽앤플레이스](output/playwright/course-pick-4k.png)

저장소 루트에서 PowerShell로 Windows Chrome을 열 수도 있습니다.

```powershell
$preview = [uri](Resolve-Path .\robot-lab-preview.html).Path
Start-Process "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" -ArgumentList $preview.AbsoluteUri
```

## 실물 로봇 없이 단원 실습하기

각 단원의 마지막 장을 열거나 강의 오른쪽 위 **단원 실습**을 누릅니다. 왼쪽에는 실물 장비가 있다면 어떻게 측정할지 적혀 있습니다. 표에서 시험할 조건의 **측정**을 누르면 모의 기록이 나타납니다. 여러 조건을 열고 같은 물리량을 눈금에서 비교해 보세요. [센서 실습 화면](output/playwright/course-lab-fhd.png)

오른쪽 **기록 해석**에는 수치와 판단 근거를, **검증 설계**에는 바꿀 조건과 독립 측정 방법을 씁니다. 단원마다 5점씩 두 문항입니다. 답안은 같은 브라우저에서 같은 강의 파일이나 주소를 다시 열면 이어집니다.

**채점용 HTML 받기**를 누르면 지금까지 쓴 전 단원의 답안이 파일 하나에 담깁니다. 내려받은 `로봇실습-답안-날짜_시각.html`을 채팅에 첨부하거나 파일 경로를 알려 주고 **“채점해줘”**라고 하세요. 작성한 문항의 점수와 근거, 보완할 설명, 다시 해 볼 측정을 받을 수 있습니다. 한 문항만 풀고 제출해도 됩니다.

## 학습 순서

| 단원 | 강의 수 (단원 실습 별도) | 한 번 해 볼 실험 |
| --- | ---: | --- |
| 1. 순기구학 | 5 | 베이스만 90° 돌린 뒤 팔 끝의 높이를 예측하고, 다른 자세에서도 FK를 MuJoCo와 대조합니다. |
| 2. 역기구학 | 4 | 같은 목표점에 닿는 두 팔꿈치 해를 찾고, 팔을 편 자세에서 사라지는 속도 방향을 읽습니다. |
| 3. 관절 동역학 | 3 | 어깨 가속도를 0으로 두고 팔꿈치만 가속했을 때 필요한 어깨 토크를 계산합니다. |
| 4. 토크 제어 | 4 | PID의 목표각을 내린 순간에 멈춰 적분 제한을 쓴 모터가 언제 제동하는지 봅니다. |
| 5. 센서와 상태 추정 | 6 | 엔코더 표본을 끊고 칼만 예측각과 공분산을 읽습니다. 같은 표본의 측정 분산을 바꿔 보정된 분포와 비교합니다. |
| 6. 6축 자세 | 4 | +179°에서 −179°로 갈 때의 회전 오차를 구하고, 여러 초기 자세에서 같은 TCP 목표를 풉니다. |
| 7. 궤적 생성 | 3 | 관절 보간과 공구 직선 보간을 비교하고, 같은 회전에 걸리는 시간을 줄여 속도·가속도 한계를 찾습니다. |
| 8. 충돌과 경로 계획 | 3 | 끝점이 안전해도 중간에 충돌하는 구간을 찾고, A*로 얻은 관절 공간 경로의 여유를 확인합니다. |
| 9. 6축 픽앤플레이스 | 5 | 공구 방향을 유지해 장애물 위로 물체를 옮깁니다. 요구 간격을 31 mm에서 32 mm로 바꿔 운반 판정을 비교합니다. |
| 10. 운반물의 동역학 | 3 | 1.4 kg 물체의 무게중심을 100 mm 옮깁니다. 가속·감속에 필요한 어깨 토크와 실제 공구 끝의 경로 오차를 비교합니다. |
| 11. 카메라와 로봇 좌표 보정 | 4 | 픽셀과 깊이로 물체의 좌표를 구하고, 표식 세 쌍으로 카메라 자세를 추정합니다. 손목에 단 카메라는 여러 축으로 기울여 찍어야 위치가 정해지는 이유를 봅니다. 보정 오차 2 mm를 허용하고도 30 mm 간격을 보장할 수 있을까요? |
| 12. 지연이 있는 피드백 제어 | 2 | 2 ms마다 찍은 엔코더에서 5주기 전의 각도를 읽습니다. 최신 표본을 쓴 경우와 모터의 제동 시각·오버슈트를 비교합니다. |
| 13. 접촉과 힘 제어 | 4 | 가속도를 올려 부품이 마찰 원뿔 밖으로 미끄러지는 순간을 찾습니다. 옆 강성을 2에서 50 N/mm로 바꿔 1 mm 어긋난 구멍에 끼워지는지 비교합니다. |
| 14. 시연으로 배우는 정책 | 4 | 실행 때만 공구를 옆으로 당겨 정책이 시연 밖으로 밀려나는지 봅니다. 두 방향 시연의 평균이 장애물로 가는 이유를 확인하고, 플로 매칭의 적분 스텝을 1에서 10으로 늘립니다. |
| 15. VLA와 월드-액션 모델 | 5 | 추론 200 ms 동안 팔이 움직일 때 새 청크의 이음매가 몇 도 튀는지 재고, 성공률 80%와 60%를 구별하려면 몇 번 시험해야 하는지 계산합니다. |

수식에서 움직임을 따라가려면 역기구학의 **속도 타원**에서 ‘원 따라가기’를 누른 뒤 ‘팔 펴기’를 눌러 보세요. 좌표 변환에서는 두 격자를 첫 연산 뒤에 멈추고, 칼만 보정에서는 같은 측정각을 둔 채 분포 폭만 바꿔 볼 수 있습니다.

토크 제어·6축 운반·지연 제어는 MuJoCo에서 계산한 기록을 재생합니다. 센서 단원은 참값이 알려진 모의 엔코더를 사용합니다. 13단원의 접촉은 정역학과 1자유도 모형으로 계산하며, 팔과 부품의 강성은 가정값입니다. 14·15단원의 정책은 신경망을 학습시키는 대신 브라우저에서 계산되는 작은 모형입니다. 논문과 개발사 발표에서 가져온 수치는 해당 장의 ‘출처’에 연결했습니다(2026년 12월 26일 확인). 모델 가정과 검사 주기, 후속 학습 자료를 정리했습니다. [웹 실습 설계](WEB_LAB_DESIGN.md) · [Modern Robotics](https://modernrobotics.northwestern.edu/nu-gm-book-resource/) · [장기 학습 계획](LEARNING_PLAN.md)

## MuJoCo 실습

저장소 루트에서 Python 가상환경을 만들고 아래 예제를 실행합니다. `--headless`를 빼면 MuJoCo 3D 뷰어가 열립니다.

### Windows PowerShell

Python 3.12로 확인했습니다. 먼저 두 예제를 창 없이 실행합니다. 1축 그래프는 Windows 임시 폴더의 `one-joint.png`에 저장됩니다.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install mujoco==3.13.0 numpy==2.5.3 matplotlib==3.11.2
.\.venv\Scripts\python.exe 03_one_joint_open_loop.py --headless --torque 1.2 --plot (Join-Path $env:TEMP 'one-joint.png')
.\.venv\Scripts\python.exe 04_three_joint_ik.py --headless --xyz 0.35 0.16 0.70
```

아래 명령은 하나씩 실행합니다. 다음 명령을 실행하기 전에 열린 뷰어를 닫습니다.

```powershell
.\.venv\Scripts\python.exe 03_one_joint_open_loop.py --torque 1.2
.\.venv\Scripts\python.exe 04_three_joint_ik.py --xyz 0.35 0.16 0.70
```

### WSL 또는 Linux

WSL에서 뷰어를 띄울 때는 WSLg가 필요합니다.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install mujoco==3.13.0 numpy==2.5.3 matplotlib==3.11.2
python 03_one_joint_open_loop.py --headless --torque 1.2 --plot /tmp/one-joint.png
python 04_three_joint_ik.py --headless --xyz 0.35 0.16 0.70
```

- [03. 1축 개루프](03_one_joint_open_loop.py)에서 토크를 바꾸고 각도와 각속도의 변화를 봅니다.
- [04. 3축 IK 추종](04_three_joint_ik.py)에서 `x, y, z` 목표를 입력하고 FK로 구한 위치와 MuJoCo에서 움직인 팔 끝의 위치를 비교합니다.
- [01. FetchReach 실행](01_fetch_reach_smoke.py)과 [02. FetchReach 제어](02_fetch_reach_controller.py)에 필요한 Gymnasium Robotics 설치 방법은 [실험 기록](LEARNING_LOG.md)에 있습니다.

## 웹 소스 수정하기

Node.js 24에서 아래 명령을 실행합니다. `npm run dev`로 개발 화면을 열 수 있습니다. `npm run build`는 저장소 루트의 `robot-lab-preview.html`을 갱신합니다.

### Windows PowerShell

```powershell
Set-Location web
node --version
npm.cmd ci
npm.cmd test
npm.cmd run build
```

### WSL 또는 Linux

```bash
cd web
npm ci
npm test
npm run build
```

강의별 식·코드·도식은 [lectures](web/lectures)에, 순서와 단원 이름은 [course-index.js](web/course-index.js)에 있습니다. [화면 작성 지침](AGENTS.md)은 글을 쓸 때 쓸 수 있는 예시와 FHD·4K 검수 기준을 담고 있습니다.

MuJoCo 모델이나 제어기를 수정했을 때는 저장소 루트에서 해당 기록을 재생성한 뒤 웹을 다시 빌드합니다. 운반물 실험은 6축 우회 실험과 기준 경로·빈 팔 실행이 일치하는지 검사하므로 `six_task.py`를 먼저 실행합니다.

```powershell
.\.venv\Scripts\python.exe course_data/servo.py
.\.venv\Scripts\python.exe course_data/six_task.py
.\.venv\Scripts\python.exe course_data/payload.py
.\.venv\Scripts\python.exe course_data/feedback_delay.py
```
