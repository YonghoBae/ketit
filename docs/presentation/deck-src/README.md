# 최종발표 덱 소스

`docs/presentation/KETIT-최종발표*.pptx`를 만드는 원본. **PPT를 직접 고쳤다면 여기를 다시 돌리지 마라 —
덮어쓴다.** 둘 중 하나만 정본으로 쓴다.

## 무엇이 PPT에서 고쳐지고 무엇이 안 고쳐지나

| | PowerPoint만으로 |
|---|---|
| 2~22장(목차·본문 전부) | **된다.** 전부 진짜 텍스트·도형이다 |
| 1~2장 표지의 위치·크기·삭제·교체 | 된다. 그림 한 장이니까 |
| **표지 안의 글자·색·모양·애니메이션** | **안 된다.** 구워진 GIF/PNG라서 여기서 다시 뽑아야 한다 |

## 표지를 고치려면

필요한 것: Google Chrome, Python 3 + Pillow (`pip3 install pillow`)

```bash
cd gif
# 1. cover.html 을 고친다 (날짜·장소·이름·색·움직임 전부 여기 있다)
#    브라우저로 cover.html?v=b&t=2000 처럼 열면 그 시점 한 프레임을 바로 볼 수 있다
python3 frames.py b      # Chrome 38회 호출 -> frames_b/*.png + plan_b.txt
python3 make.py   b      # -> cover_b.gif
cp frames_b/f000.png cover_still.png
```

그 다음 PowerPoint에서 1장의 그림을 `cover_still.png`로, 2장의 그림을 `cover_b.gif`로 바꿔 끼운다.
(덱 전체를 다시 뽑을 거면 아래 참고)

`cover.html` 안에서 만질 것:
- `HOLD/T1/T2` 와 `K0~K2`, `B3`, `GLIDE_*` — 박자와 움직임
- `?v=a` 는 다른 변주(반권이 오른쪽에 내려앉는 안). 지금 쓰는 건 `b`

## 덱 전체를 다시 뽑으려면

필요한 것: Node.js + `npm i pptxgenjs`

```bash
node gen.js                                                   # 정지판 21장
KETIT_GIF=1 KETIT_OUT="KETIT-최종발표-anim.pptx" node gen.js    # 애니메이션판 22장
```

표지가 두 장인 이유: PowerPoint는 GIF를 장표가 뜨는 순간 자동 재생한다. 재생 시점을 잡을 수가 없어서
앞에 같은 그림의 정지 PNG를 한 장 둬서 "넘겨야 뜯긴다"를 만들었다.
