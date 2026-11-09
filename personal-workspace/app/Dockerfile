FROM node:22.23-slim
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# prisma.config.ts đòi DATABASE_URL ngay cả khi chỉ generate/build; giá trị giả, không kết nối.
RUN DATABASE_URL=postgresql://build@localhost/build npm run db:generate \
 && DATABASE_URL=postgresql://build@localhost/build npm run build

ENV NODE_ENV=production
EXPOSE 3000
CMD ["sh", "-c", "npm run db:deploy && npm start"]
