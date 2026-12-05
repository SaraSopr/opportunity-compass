#!/bin/sh
# Serve the local nodes and Opportunity Compass, each on its own origin. Stop all with Ctrl+C.
# Run from the OpportunityCompass folder after: node kit/make-local.mjs
# The rogue node binds to the IPv6 loopback (--host ::1), so its host name differs from the
# others and the runtime's key cookie stays apart. Compass is opened as localhost for the same reason.
SERVE=agentic-web/skills/agentify-website/scripts/serve_site.mjs

node "$SERVE" nodes-local/trento --port 8091 --open-as 127.0.0.1 &
node "$SERVE" nodes-local/delft --port 8092 --open-as 127.0.0.1 &
node "$SERVE" nodes-local/qmul --port 8093 --open-as 127.0.0.1 &
for n in unitn:8081 tudelft:8082 qmuluni:8083; do
  [ -d "nodes-local/${n%%:*}" ] && node "$SERVE" "nodes-local/${n%%:*}" --port "${n##*:}" --open-as 127.0.0.1 &
done
node "$SERVE" nodes-local/waikato --port 8095 --open-as 127.0.0.1 &
node "$SERVE" nodes-local/hkustgz --port 8096 --open-as 127.0.0.1 &
node "$SERVE" nodes-local/rogue --host ::1 --port 8094 &
node "$SERVE" compass --port 8090 --open-as localhost &

echo "Compass http://localhost:8090/  Trento http://127.0.0.1:8091/  Delft http://127.0.0.1:8092/  QMUL http://127.0.0.1:8093/  Waikato http://127.0.0.1:8095/  HKUST-GZ http://127.0.0.1:8096/  Rogue http://[::1]:8094/"
trap 'kill 0' INT TERM
wait
