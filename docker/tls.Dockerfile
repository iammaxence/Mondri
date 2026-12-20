FROM alpine:3.22

RUN apk add --no-cache openssl
COPY docker/generate-tls.sh /usr/local/bin/generate-tls

ENTRYPOINT ["/bin/sh", "/usr/local/bin/generate-tls"]
