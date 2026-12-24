# Wandpaneel – bouwen vanuit de hoofdmap van de repo:
#   docker compose -f app/docker-compose.yml up -d --build
# anker-solix-api gebruikt syntax van Python 3.14
FROM python:3.14-slim

RUN apt-get update && apt-get install -y --no-install-recommends git ffmpeg \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY app/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Anker Solix-bibliotheek (niet op PyPI): van GitHub
ARG ANKER_REF=main
RUN git clone --depth 1 --branch ${ANKER_REF} https://github.com/thomluther/anker-solix-api /tmp/anker \
    && pip install --no-cache-dir /tmp/anker && rm -rf /tmp/anker \
    # Anker stuurt soms geen "updated_time" mee (None): de bibliotheek vangt alleen ValueError af, ook TypeError overslaan
    && f="$(python -c 'import anker_solix_api, os; print(os.path.dirname(anker_solix_api.__file__))')/poller.py" \
    && sed -i 's/contextlib.suppress(ValueError):/contextlib.suppress(ValueError, TypeError):/' "$f"

# Gezichtsherkenning (alleen x86): YuNet (gezichten vinden) en SFace (gezichten vergelijken) uit de OpenCV model zoo
RUN if [ "$(uname -m)" = "x86_64" ]; then mkdir -p /app/modellen && python -c "\
import urllib.request as u; b='https://github.com/opencv/opencv_zoo/raw/main/models/'; \
[u.urlretrieve(b + p, '/app/modellen/' + p.split('/')[1]) for p in ('face_detection_yunet/face_detection_yunet_2023mar.onnx', \
'face_recognition_sface/face_recognition_sface_2021dec.onnx')]" \
    && test "$(stat -c %s /app/modellen/face_detection_yunet_2023mar.onnx)" -gt 100000 \
    && test "$(stat -c %s /app/modellen/face_recognition_sface_2021dec.onnx)" -gt 10000000; fi
COPY app/wandpaneel ./wandpaneel
COPY config/www/paneel ./wandpaneel/static/scene
# De vaste lichtgele stippellijn zon → panelen eruit: het paneel tekent zelf een bewegende lijn, alleen bij opwek.
# Verbruik links en Zon daarnaast (de waarden staan in app.js, SCENE); de bron blijft gelijk voor Home Assistant.
# Daarna Engelse tekeningen (labels onderin) voor het dashboard in het Engels.
RUN cd wandpaneel/static/scene && sed -i '/stroke="#fff1a8"/d' nu-basis.svg nu-nacht.svg woning.svg \
    && sed -i -e 's/x="100" y="396">Zon</x="300" y="396">Zon</' -e 's/x="300" y="396">Verbruik</x="100" y="396">Verbruik</' nu-basis.svg nu-nacht.svg woning.svg \
    && for f in nu-basis nu-nacht woning; do \
      sed -e 's/>Zon</>Solar</' -e 's/>Verbruik</>Usage</' -e 's/>Net</>Grid</' "$f.svg" > "$f-en.svg"; done

ENV WANDPANEEL_DATA=/data PYTHONUNBUFFERED=1
USER 1000:1000
EXPOSE 8080
CMD ["uvicorn", "wandpaneel.main:app", "--host", "0.0.0.0", "--port", "8080"]
