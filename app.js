require("dotenv").config();
const connectDB = require("./db/connect");
const express = require("express");
const app = express();
const tasks = require("./routes/tasks");
const cors = require("cors");
const userRoutes = require("./routes/userRoutes");
const rateLimit = require("express-rate-limit");

const allowedOrigins = (
  process.env.ALLOWED_ORIGINS || "http://localhost:3000"
).split(",");

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: "Too many login attempts, please try again later",
  standardHeaders: true,
  legacyHeaders: false,
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: "Too many accounts created from this IP, please try again later",
});
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
});

app.use(express.json({ limit: "3mb" }));

app.use("/api/v1/tasks", apiLimiter, tasks);

app.use("/api/v1/user/register", registerLimiter);
app.use("/api/v1/user/login", loginLimiter);
app.use("/api/v1/user", userRoutes);

app.use("*", (req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

const start = async () => {
  try {
    const mongouri = `mongodb://${process.env.MONGO_HOST}:${process.env.MONGO_PORT}/${process.env.MONGO_INITDB_DATABASE}`;
    await connectDB(mongouri);
    console.log("connected to db");
    const APP_PORT = process.env.APP_PORT;
    app.listen(APP_PORT, console.log("server is running on port " + APP_PORT));
  } catch (e) {
    console.log(e.message);
  }
};
start();
