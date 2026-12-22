# Build first from the repository root: bun build server/students/main.ts --target=bun --outfile server/students/dist/main.js
FROM oven/bun:1.4.5-alpine
WORKDIR /students
COPY dist/main.js ./
CMD ["bun", "main.js"]
