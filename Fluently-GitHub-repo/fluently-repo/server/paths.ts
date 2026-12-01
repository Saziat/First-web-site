// Where the app lives and where it keeps its small data files.
import path from "path";

declare const __dirname: string;

const isProd = process.env.NODE_ENV === "production";
/** Folder that holds server.cjs + dist/ in production; the project folder in development. */
export const APP_ROOT: string = isProd && typeof __dirname !== "undefined" ? __dirname : process.cwd();
export const DATA_DIR: string = process.env.DATA_DIR || path.join(APP_ROOT, "data");
