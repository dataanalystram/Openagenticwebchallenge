set -e
FONT=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
S=openlist-demo-screen.mp4; C=openlist-real-ai-chat-fast.mp4
i=0; : > seg/list.txt
seg(){ i=$((i+1)); n=$(printf seg/%02d.mp4 $i); src=$1; st=$2; d=$3; cap="$4"
  printf '%s' "$cap" > seg/cap$i.txt
  vf="scale=1280:720,setsar=1,fps=30"
  if [ -n "$cap" ]; then vf="$vf,drawtext=fontfile=$FONT:textfile=seg/cap$i.txt:x=40:y=h-70:fontsize=26:fontcolor=0xf7f4ec:box=1:boxcolor=0x0f4c4aE6:boxborderw=14"; fi
  if [[ $src == *.png ]]; then ffmpeg -v error -y -loop 1 -t $d -i $src -vf "$vf,format=yuv420p" -c:v libx264 -preset veryfast -crf 20 $n
  else ffmpeg -v error -y -ss $st -t $d -i $src -vf "$vf,format=yuv420p" -an -c:v libx264 -preset veryfast -crf 20 $n; fi
  echo "file '$(basename $n)'" >> seg/list.txt; }
seg cards/title.png 0 7 ""
seg $S 0 10 "1  The problem: phone after phone, no GP, no proof"
seg $S 10 7 "Today vs with OpenList"
seg cards/built.png 0 7 ""
seg $S 17 8 "2  Search. Nothing is sent until you agree"
seg $S 25 5 "Each practice's own agent answers from its own rules"
seg $S 30 10 "Real HSE list: 2,876 medical card GPs. Log each phone answer"
seg $S 40 5 "Every answer dated and fingerprinted"
seg $S 46 9 "Your letter to the HSE, built from the record"
seg $S 57 7 "3  How the agents work: your browser, your own key"
seg $C 4 12 "Real AI model via Otari asks your OK, then each practice's agent"
seg $C 36 10 "Answers saved. Next step: the HSE route"
seg $S 71 5 "Any practice joins with one file and one command"
seg cards/close.png 0 9 ""
cd seg && ffmpeg -v error -y -f concat -safe 0 -i list.txt -c copy ../OpenList-submission-silent.mp4
