# Arduino UNO Q Edge AI Bridge

Run `edge_ai_server.py` on your **Arduino UNO Q** Debian Linux MPU to connect the board's local Edge AI model (Ollama or `llama.cpp`) directly to the **StockQR** website.

## 1. Start the Edge AI Runtime on the UNO Q Board
Using Ollama on the UNO Q (or `llama.cpp` server):
```bash
ollama pull qwen3.5:0.8b
ollama serve
```

## 2. Start the Bridge Server on the UNO Q Board
Uses Python 3 standard library only (no extra dependencies required):
```bash
PORT=5000 LOCAL_AI_URL=http://127.0.0.1:11434/api/chat LOCAL_AI_MODEL=qwen3.5:0.8b python3 edge_ai_server.py
```

## 3. Connect from the StockQR Website
Either:
- Open the **Uno Q AI** floating clay mascot on the website, click the **Settings (⚙)** icon, and enter `http://<UNO_Q_IP>:5000/api/chat` (or `http://<UNO_Q_IP>:11434/api/chat` directly), **or**
- Set `UNOQ_AI_URL=http://<UNO_Q_IP>:5000/api/chat` and `UNOQ_AI_MODEL=qwen3.5:0.8b` inside `backend/.env`.
