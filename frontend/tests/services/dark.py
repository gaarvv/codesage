"""Plays computers without power: python3 dark.py <port> … says "dark" when it's ready, and goes on until it's killed.

Somebody listens on each port, but never picks up, and a small queue is full already. So whoever
knocks hears nothing at all, not even a no, as if the packets had got lost.
"""
import socket
import sys
import time

held = []
for port in map(int, sys.argv[1:]):
    deaf = socket.socket()
    deaf.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    deaf.bind(('127.0.0.1', port))
    deaf.listen(0)
    held.append(deaf)
    for _ in range(4):
        waiting = socket.socket()
        waiting.setblocking(False)
        waiting.connect_ex(('127.0.0.1', port))
        held.append(waiting)
time.sleep(0.2)
print('dark', flush=True)
time.sleep(3600)
