require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const pool = require('./db');
const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');
const ordersRouter = require('./routes/orders');
const usersRouter = require('./routes/users');
const staffRouter = require('./routes/staff');
const cardsRouter = require('./routes/cards');

const dishesRouter = require('./routes/dishes');
const slotsRouter = require('./routes/slots');

const authRouter = require('./routes/auth');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Swagger: документация API, строится из комментариев @swagger в routes
const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: '3.0.0',
    components: { securitySchemes: { token: { type: 'http', scheme: 'bearer' } } },
    security: [{ token: [] }],
    info: {
      title: 'CampusEats API',
      version: '1.0.0',
      description: 'API платформы предзаказа еды в кампусе',
    },
  },
  apis: ['./routes/*.js'],
});
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// Проверка связи с базой
app.get('/api/health', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW() AS time');
    res.json({ status: 'ok', dbTime: result.rows[0].time });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', message: 'Нет связи с БД' });
  }
});

app.use('/api', authRouter.guard);
app.use('/api/auth', authRouter);
app.use('/api/account', require('./routes/account'));
app.use('/api/dishes', dishesRouter);
app.use('/api/slots', slotsRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/users', usersRouter);
app.use('/api/staff', staffRouter);
app.use('/api/cards', cardsRouter);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Сервер запущен: http://localhost:${PORT}`);
});