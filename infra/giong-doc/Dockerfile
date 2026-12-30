# Máy đọc tiếng Việt (Piper) cho màn hình không có giọng đọc cài sẵn. Xem README.md.
FROM python:3.12-slim
RUN pip install --no-cache-dir piper-tts==1.9.3
ARG GIONG=vi_VN-vais1000-medium
# Giọng tải từ kho giọng Piper chính thức lúc dựng ảnh (máy chủ cần ra được huggingface.co khi dựng; chạy thì không cần mạng).
RUN mkdir -p /giong && python -m piper_tts.download_voices --data-dir /giong "$GIONG" \
 && test -s "/giong/$GIONG.onnx" && test -s "/giong/$GIONG.onnx.json"
COPY infra/giong-doc/may_doc.py /app/may_doc.py
ENV GIONG=/giong/${GIONG}.onnx DEM=/dem CONG=5100 PYTHONUNBUFFERED=1
USER 10101
EXPOSE 5100
HEALTHCHECK --interval=60s --timeout=5s CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:5100/khoe',timeout=4)"
CMD ["python", "/app/may_doc.py"]
