#!/usr/bin/env bash
quiet=0
number=0
files=()
opts=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    -q) quiet=1; shift;;
    -n) number=1; shift;;
    --) shift; break;;
    -*) shift;;
    *) break;;
  esac
done
pattern="$1"; shift || true
if [[ -z "$pattern" ]]; then
  echo "rg shim: missing PATTERN" >&2
  exit 2
fi
if [[ $# -gt 0 ]]; then
  files=("$@")
else
  files=(".")
fi
[[ $quiet -eq 1 ]] && opts+=("-q")
[[ $number -eq 1 ]] && opts+=("-n")
exec grep "${opts[@]}" -- "$pattern" "${files[@]}"
