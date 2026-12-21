import { io } from "socket.io-client";

// Production and the Vite development proxy both use the page's origin.
export default io();
