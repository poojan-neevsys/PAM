#!/usr/bin/env bash
# End-to-end check against a running backend on :5080
set -e
API=${API:-http://localhost:5080}
echo "== ingest routed request (2501HSXX01) =="
curl -s -X POST $API/api/payment-requests/ingest -H 'Content-Type: application/json' \
  -d '{"documentNumber":"2501HSXX01","amount":25000,"reason":"Drawdown"}'; echo
echo "== ingest unroutable request (2701IASOSR) =="
curl -s -X POST $API/api/payment-requests/ingest -H 'Content-Type: application/json' \
  -d '{"documentNumber":"2701IASOSR","amount":9000,"reason":"Drawdown"}'; echo
echo "== queue =="
curl -s $API/api/payment-requests; echo
echo "== return of funds on request 1 =="
curl -s -X POST $API/api/payment-requests/1/decision -H 'Content-Type: application/json' \
  -d '{"type":"ReturnOfFunds","user":"gmo@example.gov","returnOption":"DoNotReopen","note":"Recipient returning funds"}'; echo
echo "(check backend log for the PMS email wording)"
