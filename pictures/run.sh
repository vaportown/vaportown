set -e
node apps/site/build.mjs
node pictures/pics.mjs base- / --w=1440 --theme=light --full
