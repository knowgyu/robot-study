# 매니퓰레이터 공학 · 로봇 실습

순기구학에서 시작해 6축 로봇팔로 물체를 집고 옮기는 과정을 다루는 한국어 강의입니다. 관절각, 토크, 센서 조건이나 경로를 바꾸면 같은 장의 그림과 측정값이 함께 바뀝니다. 기계공학 학부에서 배운 역학과 행렬을 바탕으로, 특이점·상태 추정·자세 제어까지 이어갑니다.

## 바로 시작하기

저장소의 **[robot-lab-preview.html](robot-lab-preview.html)**을 내려받아 Chrome에서 엽니다. 수식 글꼴과 실험 데이터가 포함된 단일 HTML입니다. FHD 이상 데스크톱에서 강의 한 장을 한 화면에 볼 수 있습니다.

- **처음에는** 링크 회전각 θ를 0°로 두고 원점의 x 좌표만 옮겨 보세요. 링크에서 잰 좌표 ¹p와 베이스에서 잰 좌표 ⁰p 중 어느 쪽이 바뀌나요?
- **이동할 때는** ← → 키 또는 아래의 이전·다음을 씁니다. 오른쪽 위 강의 목차에서 원하는 장으로 바로 갈 수 있습니다.
- **시간을 비교할 때는** 재생 중 잠시 멈추거나 시각을 직접 입력하고 Enter를 누릅니다. 픽앤플레이스에서는 부착·우회·해제 시점으로도 바로 이동합니다.

실제 강의 화면을 원본 크기로 볼 수 있습니다. [FHD 베이스 회전](output/playwright/course-fk-fhd.png) · [4K 픽앤플레이스](output/playwright/course-pick-4k.png)

저장소 루트에서 PowerShell로 Windows Chrome을 열 수도 있습니다.

```powershell
$preview = [uri](Resolve-Path .\robot-lab-preview.html).Path
Start-Process "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" -ArgumentList $preview.AbsoluteUri
```

## 학습 순서

| 단원 | 강의 수 | 한 번 해 볼 실험 |
| --- | ---: | --- |
| 1. 순기구학 | 5 | 베이스만 90° 돌린 뒤 팔 끝의 높이를 예측하고, 다른 자세에서도 FK를 MuJoCo와 대조합니다. |
| 2. 역기구학 | 4 | 같은 목표점에 닿는 두 팔꿈치 해를 찾고, 팔을 편 자세에서 사라지는 속도 방향을 읽습니다. |
| 3. 관절 동역학 | 3 | 어깨 가속도를 0으로 두고 팔꿈치만 가속했을 때 필요한 어깨 토크를 계산합니다. |
| 4. 토크 제어 | 4 | PID의 목표각을 내린 순간에 멈춰 적분 제한을 쓴 모터가 언제 제동하는지 봅니다. |
| 5. 센서와 상태 추정 | 5 | 엔코더 표본을 끊고 칼만 예측각과 공분산을 읽습니다. 측정이 돌아오는 순간과 비교합니다. |
| 6. 6축 자세 | 4 | +179°에서 −179°로 갈 때의 회전 오차를 구하고, 여러 초기 자세에서 같은 TCP 목표를 풉니다. |
| 7. 궤적 생성 | 3 | 관절 보간과 공구 직선 보간을 비교하고, 같은 회전에 걸리는 시간을 줄여 속도·가속도 한계를 찾습니다. |
| 8. 충돌과 경로 계획 | 3 | 끝점이 안전해도 중간에 충돌하는 구간을 찾고, A*로 얻은 관절 공간 경로의 여유를 확인합니다. |
| 9. 6축 픽앤플레이스 | 5 | 공구 방향을 유지해 장애물 위로 물체를 옮깁니다. 요구 간격을 31 mm에서 32 mm로 바꿔 운반 판정을 비교합니다. |

토크 제어와 6축 실행 화면은 MuJoCo에서 계산한 기록을 재생합니다. 센서 단원은 참값을 알 수 있는 모의 엔코더를 사용합니다. 최종 과제의 부품 간격, 검사 주기, 강체 부착 가정은 [웹 실습 설계](WEB_LAB_DESIGN.md)에 있습니다. 추가로 읽을 자료는 [Modern Robotics](https://modernrobotics.northwestern.edu/nu-gm-book-resource/)와 [장기 학습 계획](LEARNING_PLAN.md)에 정리했습니다.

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

MuJoCo 모델이나 제어기를 수정했을 때는 저장소 루트에서 두 생성기를 실행한 뒤 웹을 다시 빌드합니다. Windows에서는 위에서 만든 가상환경을 사용합니다.

```powershell
.\.venv\Scripts\python.exe course_data/servo.py
.\.venv\Scripts\python.exe course_data/six_task.py
```
