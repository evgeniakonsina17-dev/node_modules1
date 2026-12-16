const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const db = new sqlite3.Database(path.join(__dirname, 'database.db'));

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS Подразделения (
    КодПодразделения INTEGER PRIMARY KEY AUTOINCREMENT,
    Наименование TEXT NOT NULL
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS Оборудование (
    КодОборудования INTEGER PRIMARY KEY AUTOINCREMENT,
    Наименование TEXT NOT NULL,
    Тип TEXT,
    ДатаУстановки TEXT,
    КодПодразделения INTEGER,
    Ответственный TEXT,
    Статус TEXT DEFAULT 'В работе',
    ДатаСледующегоТО TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS ТехническоеОбслуживание (
    КодТО INTEGER PRIMARY KEY AUTOINCREMENT,
    КодОборудования INTEGER,
    ДатаТО TEXT,
    ВидРабот TEXT,
    Исполнитель TEXT,
    Стоимость INTEGER DEFAULT 0
  )`);

  // Добавляем колонку стоимости, если её еще нет
  db.all("PRAGMA table_info(ТехническоеОбслуживание)", (err, columns) => {
    if (columns && !columns.some(c => c.name === 'Стоимость')) {
      db.run("ALTER TABLE ТехническоеОбслуживание ADD COLUMN Стоимость INTEGER DEFAULT 0");
    }
  });

  // Стартовые подразделения
  db.get('SELECT COUNT(*) as c FROM Подразделения', (err, row) => {
    if (row && row.c === 0) {
      const stmt = db.prepare('INSERT INTO Подразделения (Наименование) VALUES (?)');
      ['Ленинградский РЭС', 'Кореновский РЭС', 'Павловский РЭС', 'Диспетчерская служба'].forEach(n => stmt.run(n));
      stmt.finalize();
    }
  });

  // Стартовое оборудование
  db.get('SELECT COUNT(*) as c FROM Оборудование', (err, row) => {
    if (row && row.c === 0) {
      const stmt = db.prepare(`INSERT INTO Оборудование 
        (Наименование, Тип, ДатаУстановки, КодПодразделения, Ответственный, Статус, ДатаСледующегоТО) 
        VALUES (?, ?, ?, ?, ?, ?, ?)`);
      const items = [
        ['Трансформатор ТМ-400', 'Трансформатор', '2018-05-12', 1, 'Иванов И.И.', 'В работе', '2026-03-15'],
        ['Счётчик Меркурий 230', 'Счётчик', '2020-09-01', 1, 'Петров П.П.', 'В работе', '2026-09-01'],
        ['ЛЭП-0,4 кВ участок 12', 'Линия электропередачи', '2015-03-20', 2, 'Сидоров С.С.', 'На ТО', '2026-01-10'],
        ['Трансформатор ТМ-630', 'Трансформатор', '2017-11-05', 2, 'Иванов И.И.', 'В работе', '2026-11-05'],
        ['Распределительный пункт РП-3', 'Распределительный пункт', '2014-07-18', 3, 'Кузнецов К.К.', 'В работе', '2026-07-18'],
        ['Счётчик Энергомера CE102', 'Счётчик', '2021-02-14', 3, 'Петров П.П.', 'В работе', '2026-02-14'],
        ['Трансформатор ТМ-250', 'Трансформатор', '2019-08-30', 1, 'Сидоров С.С.', 'Списано', '2025-08-30'],
        ['ЛЭП-10 кВ участок 7', 'Линия электропередачи', '2016-12-01', 2, 'Кузнецов К.К.', 'В работе', '2026-12-01'],
        ['Счётчик Меркурий 234', 'Счётчик', '2022-04-22', 3, 'Иванов И.И.', 'На ТО', '2026-04-22'],
        ['Распределительный пункт РП-5', 'Распределительный пункт', '2013-06-10', 1, 'Петров П.П.', 'В работе', '2026-06-10']
      ];
      items.forEach(i => stmt.run(i));
      stmt.finalize();
    }
  });

  // Стартовые записи о ТО
  db.get('SELECT COUNT(*) as c FROM ТехническоеОбслуживание', (err, row) => {
    if (row && row.c === 0) {
      const stmt = db.prepare(`INSERT INTO ТехническоеОбслуживание 
        (КодОборудования, ДатаТО, ВидРабот, Исполнитель, Стоимость) VALUES (?, ?, ?, ?, ?)`);
      const toItems = [
        [1, '2025-11-10', 'Плановый осмотр', 'Иванов И.И.', 15000],
        [2, '2025-11-15', 'Замена счетчика', 'Петров П.П.', 4500],
        [3, '2025-12-01', 'Обслуживание ЛЭП', 'Сидоров С.С.', 32000],
        [5, '2025-10-20', 'Ремонт РП', 'Кузнецов К.К.', 8700],
        [8, '2025-12-05', 'Осмотр изоляции', 'Кузнецов К.К.', 12000]
      ];
      toItems.forEach(i => stmt.run(i));
      stmt.finalize();
    }
  });
});

// API Оборудование
app.get('/api/oborudovanie', (req, res) => {
  const q = `SELECT o.*, p.Наименование AS Подразделение FROM Оборудование o LEFT JOIN Подразделения p ON o.КодПодразделения = p.КодПодразделения ORDER BY o.КодОборудования`;
  db.all(q, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/oborudovanie', (req, res) => {
  const { Наименование, Тип, ДатаУстановки, КодПодразделения, Ответственный, Статус, ДатаСледующегоТО } = req.body;
  if (!Наименование) return res.status(400).json({ error: 'Введите наименование' });
  db.run(`INSERT INTO Оборудование (Наименование, Тип, ДатаУстановки, КодПодразделения, Ответственный, Статус, ДатаСледующегоТО) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [Наименование, Тип, ДатаУстановки, КодПодразделения, Ответственный, Статус || 'В работе', ДатаСледующегоТО],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID });
    });
});

app.put('/api/oborudovanie/:id', (req, res) => {
  const { Наименование, Тип, ДатаУстановки, КодПодразделения, Ответственный, Статус, ДатаСледующегоТО } = req.body;
  db.run(`UPDATE Оборудование SET Наименование=?, Тип=?, ДатаУстановки=?, КодПодразделения=?, Ответственный=?, Статус=?, ДатаСледующегоТО=? WHERE КодОборудования=?`,
    [Наименование, Тип, ДатаУстановки, КодПодразделения, Ответственный, Статус, ДатаСледующегоТО, req.params.id],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ updated: this.changes });
    });
});

app.delete('/api/oborudovanie/:id', (req, res) => {
  db.run('DELETE FROM Оборудование WHERE КодОборудования = ?', [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ deleted: this.changes });
  });
});

// API Подразделения
app.get('/api/podrazdeleniya', (req, res) => {
  db.all('SELECT * FROM Подразделения', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// API ТО
app.get('/api/to', (req, res) => {
  const q = `SELECT t.*, o.Наименование AS Оборудование FROM ТехническоеОбслуживание t LEFT JOIN Оборудование o ON t.КодОборудования = o.КодОборудования ORDER BY t.ДатаТО DESC`;
  db.all(q, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/to', (req, res) => {
  const { КодОборудования, ДатаТО, ВидРабот, Исполнитель, Стоимость } = req.body;
  db.run(`INSERT INTO ТехническоеОбслуживание (КодОборудования, ДатаТО, ВидРабот, Исполнитель, Стоимость) VALUES (?, ?, ?, ?, ?)`,
    [КодОборудования, ДатаТО, ВидРабот, Исполнитель, Стоимость || 0],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID });
    });
});

app.delete('/api/to/:id', (req, res) => {
  db.run('DELETE FROM ТехническоеОбслуживание WHERE КодТО = ?', [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ deleted: this.changes });
  });
});

// ПОЛЬЗОВАТЕЛИ
const USERS = { 
  admin: 'admin123', 
  rabotnik: '123',
  guest: 'guest123'
};

app.post('/api/login', (req, res) => {
  const { login, password } = req.body;
  if (USERS[login] && USERS[login] === password) {
    res.json({ ok: true, user: login });
  } else {
    res.status(401).json({ error: 'Неверный логин или пароль' });
  }
});

app.listen(3000, () => console.log('Сервер: http://localhost:3000'));