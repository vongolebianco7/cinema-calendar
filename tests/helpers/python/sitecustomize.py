"""Loaded by the local servers that browser tests start with `python -m http.server`.

The standard listener keeps only five waiting connections. A page that opens many files at once
overflows it, the kernel makes the browser retry for up to half a minute, and the test times out.
"""
import socketserver

socketserver.TCPServer.request_queue_size = 256
