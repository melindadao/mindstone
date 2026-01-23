import express from "express";
import fs from "node:fs/promises";
import dotenv from 'dotenv';
dotenv.config();

import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Try grabbing the PORT and HOST variables from the environment, or use localhost:3000 as a default.
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const HOST = process.env.HOST ?? "localhost";

// Get the default mode
const MODE = process.env.MODE ? "cloud";

localStorage.setItem("mode", MODE);

const app = express();

app.use(
    express.static("public/")
);

app.set('view engine', 'ejs');
app.set('views', './views');

app.get('/', (req, res) => {
    res.render('index', { promptToken: process.env.PROMPT_REAGENT_TOKEN || '' });
});

app.listen(PORT, HOST, () => {
    console.log(`Server listening at http://${HOST}:${PORT}`);
});
