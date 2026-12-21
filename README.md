# PeerDrop

[Open PeerDrop](https://peerdrop-production-b92912fb.up.railway.app/)

Send a file up to 50 MB between two browsers without creating an account. The sender shares a room link, and the receiver's browser checks the file against the sender's SHA-256 digest before starting the download.

## Share a file

1. Select **Create Room** on the sending device.
2. Select **Copy link** and send the invite privately to the receiver. They can also enter the room ID on the home page.
3. Wait for the data channel to open. Choose a file or drop it into the sender window, then select **Send File**.
4. Keep both tabs open until the receiver sees **Verified**. Check the browser's downloads if the file doesn't open automatically.

Anyone with the link can join an available room. Only open invitations and files from people you trust.

## Screenshots

[Desktop home screen](docs/screenshots/home.png) · [Mobile transfer view](docs/screenshots/mobile.png)

<p>
  <img src="docs/screenshots/home.png" width="72%" alt="Desktop home screen with Create Room and Join Room controls">
  <img src="docs/screenshots/mobile.png" width="22%" alt="Mobile receiver view showing a verified file at 100 percent">
</p>

## How it works

The React client uses Socket.IO to exchange connection information through a Node.js and Express server. Each room accepts two participants. The browsers send file chunks over a WebRTC data channel and display progress and transfer speed.

```text
Sender  ←── Socket.IO signaling server ──→  Receiver
Sender  ─────── WebRTC file data ───────→  Receiver
```

The application server doesn't store uploaded files. STUN helps browsers establish a direct connection. On networks that block direct connections, an optional TURN service can relay the traffic. The receiver assembles the file in memory. A hash match confirms the bytes match the supplied digest, but it doesn't identify the sender or establish that a file is safe.

## Run locally

Use Node.js 24 and npm. Clone the repository and start the signaling server in the first terminal.

```bash
git clone https://github.com/SaurabhJ22/PeerDrop.git
cd PeerDrop/server
npm ci
cp -n .env.example .env
npm start
```

Open a second terminal in the PeerDrop repository root.

```bash
cd client
npm ci
npm run dev
```

Open http://localhost:5173 in two browser windows. Vite forwards Socket.IO traffic to port 5000. The following values in server/.env are for local development only.

```env
PORT=5000
CLIENT_URL=http://localhost:5173
```

Run `npm run lint` and `npm run build` from the client directory to check the frontend.

## Deploy on Railway

Deploy the repository root using the included Dockerfile. Express serves the built frontend and handles signaling on Railway's assigned port. Generate an HTTPS domain, use `/health` for health checks, and keep one replica because room membership lives in memory. The browser uses the same origin for signaling, so no frontend environment variables are needed.

### Optional TURN relay

Leave both settings unset for direct connections. To use a coturn-compatible relay with temporary credentials, set `TURN_URL` and `TURN_SHARED_SECRET` in the server's private environment. Use the relay's TURN URI and matching REST shared secret. Never put the secret in client code or commit it.

Paired browsers receive credentials valid for 15 minutes. Rooms are open to anyone with an invite, and anyone can create a room. Configure relay quotas and spending limits before enabling this on a public deployment.

## Limitations

- Two browsers per room and one file per transfer.
- Interrupted transfers must restart from the beginning.
- Some network combinations require a relay.

## Author

[Saurabh](https://github.com/SaurabhJ22)
