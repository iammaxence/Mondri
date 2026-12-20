#!/bin/sh
set -eu
umask 077

hostname=mondri.dev.local
ca_dir=${CA_DIR:-/ca}
tls_dir=${TLS_DIR:-/certs}
export_dir=${EXPORT_DIR:-/export}
authority="$ca_dir/authority"
ca_cert="$authority/root.crt"
ca_key="$authority/root.key"
server_cert="$tls_dir/$hostname.pem"
server_key="$tls_dir/$hostname-key.pem"
work_dir=

cleanup() {
  if [ -n "$work_dir" ]; then
    rm -rf "$work_dir"
  fi
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

certificate_matches_key() {
  certificate_public_key=$(openssl x509 -in "$1" -pubkey -noout) || return 1
  private_public_key=$(openssl pkey -in "$2" -pubout) || return 1
  [ "$certificate_public_key" = "$private_public_key" ]
}

if [ ! -d "$authority" ]; then
  work_dir=$(mktemp -d "$ca_dir/.authority.XXXXXX")
  openssl req -x509 -newkey rsa:3072 -noenc -sha256 -days 3650 \
    -subj '/CN=Mondri Local Development CA' \
    -addext 'basicConstraints=critical,CA:TRUE,pathlen:0' \
    -addext 'keyUsage=critical,keyCertSign,cRLSign' \
    -keyout "$work_dir/root.key" -out "$work_dir/root.crt"
  mv "$work_dir" "$authority"
  work_dir=
fi

if ! certificate_matches_key "$ca_cert" "$ca_key" ||
   ! openssl verify -CAfile "$ca_cert" "$ca_cert" >/dev/null; then
  printf '%s\n' 'Mondri local CA is invalid. Restore its volume or create a new CA and trust it again.' >&2
  exit 1
fi

if [ ! -s "$server_cert" ] || [ ! -s "$server_key" ] ||
   ! openssl x509 -in "$server_cert" -checkend 2592000 -noout >/dev/null ||
   ! certificate_matches_key "$server_cert" "$server_key" ||
   ! openssl verify -CAfile "$ca_cert" -purpose sslserver -verify_hostname "$hostname" "$server_cert" >/dev/null; then
  work_dir=$(mktemp -d "$tls_dir/.server.XXXXXX")
  cat > "$work_dir/extensions.cnf" <<EOF
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=DNS:$hostname
EOF
  openssl req -new -newkey rsa:2048 -noenc -sha256 -subj "/CN=$hostname" \
    -keyout "$work_dir/server.key" -out "$work_dir/server.csr"
  serial=$(openssl rand -hex 16)
  openssl x509 -req -in "$work_dir/server.csr" -CA "$ca_cert" -CAkey "$ca_key" \
    -set_serial "0x$serial" -sha256 -days 365 -extfile "$work_dir/extensions.cnf" \
    -out "$work_dir/server.crt"
  openssl verify -CAfile "$ca_cert" -purpose sslserver -verify_hostname "$hostname" "$work_dir/server.crt"
  mv "$work_dir/server.key" "$server_key"
  mv "$work_dir/server.crt" "$server_cert"
  cleanup
  work_dir=
fi

work_dir=$(mktemp -d "$export_dir/.public-ca.XXXXXX")
cp "$ca_cert" "$work_dir/mondri-local-ca.crt"
chmod 0644 "$work_dir/mondri-local-ca.crt"
mv "$work_dir/mondri-local-ca.crt" "$export_dir/mondri-local-ca.crt"
