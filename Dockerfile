FROM node:22-bookworm-slim

ENV NODE_ENV=production
ENV DATA_DIR=/var/data
WORKDIR /app

# FFmpeg is required by the audio/video editing endpoints.
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build

EXPOSE 3000
CMD ["npm", "run", "start:prod"]
