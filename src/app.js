import express from "express";
import toolRoutes from "./routes/tool.routes.js";
import {errorMiddleware} from "./middlewares/error.middleware.js";
import { resetTools } from "./controllers/tool.controller.js";

const app = express();

app.use(express.json());

app.use("/tools", toolRoutes);
app.post("/reset", resetTools);

app.use(errorMiddleware);

export default app;
