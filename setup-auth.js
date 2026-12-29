// Запустить один раз из папки проекта: node setup-auth.js
const fs = require('fs');

function edit(file, change) {
  const before = fs.readFileSync(file, 'utf8');
  const after = change(before);
  if (after !== before) fs.writeFileSync(file, after);
  console.log(after !== before ? 'изменён:' : 'без изменений:', file);
}

edit('server.js', (text) => {
  if (text.includes('authRouter')) return text;
  if (!text.includes("app.use('/api/dishes'")) throw new Error("В server.js нет строки app.use('/api/dishes'");
  return text
    .replace("app.use('/api/dishes'", "app.use('/api', authRouter.guard);\napp.use('/api/auth', authRouter);\napp.use('/api/dishes'")
    .replace('const app = express();', "const authRouter = require('./routes/auth');\n\nconst app = express();")
    .replace("openapi: '3.0.0',", "openapi: '3.0.0',\n    components: { securitySchemes: { token: { type: 'http', scheme: 'bearer' } } },\n    security: [{ token: [] }],");
});

for (const page of ['index', 'order', 'profile', 'staff', 'dish']) {
  edit(`public/${page}.html`, (text) =>
    text.includes('js/session.js') ? text : text.replace('<script src=', '<script src="js/session.js"></script>\n  <script src='));
}
for (const name of ['app', 'profile', 'dish']) {
  edit(`public/js/${name}.js`, (text) => text.replace(/^const USER_ID = .*\r?\n/m, ''));
}
