FROM node:22-alpine

WORKDIR /app

# Install backend dependencies
COPY backend/package*.json ./backend/
RUN cd backend && npm install --omit=dev

# Build frontend production bundle
COPY frontend/package*.json ./frontend/
RUN cd frontend && npm install
COPY frontend ./frontend
RUN cd frontend && npm run build && rm -rf node_modules

# Copy backend source
COPY backend ./backend

# Persistent SQLite directory
RUN mkdir -p /data
ENV NODE_ENV=production
ENV PORT=5001
ENV DATA_DIR=/data

EXPOSE 5001

CMD ["node", "backend/src/app.js"]
