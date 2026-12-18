#!/usr/bin/env python3
"""
Converts a Maia network (an lc0 .pb.gz weights file) into the small binary
file the game loads, vendor/maia/maia-NNNN.bin.

  python3 tools/convert-maia.py maia-1100.pb.gz vendor/maia/maia-1100.bin

Needs the protobuf package and lc0's net.proto compiled to net_pb2.py
(python3 -m grpc_tools.protoc -I. --python_out=. net.proto), found on the
Python path. Only the layers the move choice needs are kept: the input
convolution, the residual tower and the policy head. The value head is
dropped. The numbers stay in lc0's 16-bit form (a minimum and maximum per
layer and 16-bit steps between them), so nothing is lost in conversion.

File layout: the 4 bytes 'MAIA', a little-endian uint32 giving the length of
a JSON header, the header, padding to an even offset, then each layer's
uint16 values in the order the header lists them.
"""
import gzip, json, struct, sys
import net_pb2

src, dst = sys.argv[1], sys.argv[2]
net = net_pb2.Net()
net.ParseFromString(gzip.open(src).read())
nf = net.format.network_format
assert net.format.weights_encoding == net_pb2.Format.LINEAR16
assert nf.input == net_pb2.NetworkFormat.INPUT_CLASSICAL_112_PLANE, 'only the classical 112-plane input is supported'
assert nf.policy == net_pb2.NetworkFormat.POLICY_CONVOLUTION, 'only the convolution policy head is supported'
assert nf.network == net_pb2.NetworkFormat.NETWORK_SE_WITH_HEADFORMAT

w = net.weights
layers = []
def conv(prefix, block):
    for f, v in block.ListFields():
        layers.append((f'{prefix}.{f.name}', v))
conv('input', w.input)
for i, r in enumerate(w.residual):
    conv(f'res{i}.conv1', r.conv1)
    conv(f'res{i}.conv2', r.conv2)
    for f, v in r.se.ListFields():
        layers.append((f'res{i}.se.{f.name}', v))
conv('policy1', w.policy1)
conv('policy', w.policy)

header = {
    'version': 1, 'source': src.split('/')[-1], 'blocks': len(w.residual),
    'filters': len(w.input.bn_means.params) // 2,
    'layers': [{'name': n, 'n': len(v.params) // 2, 'min': v.min_val, 'max': v.max_val} for n, v in layers],
}
hj = json.dumps(header, separators=(',', ':')).encode()
pad = (8 + len(hj)) % 2
with open(dst, 'wb') as out:
    out.write(b'MAIA' + struct.pack('<I', len(hj) + pad) + hj + b' ' * pad)
    for _, v in layers:
        out.write(v.params)
print(dst, sum(l['n'] for l in header['layers']), 'numbers')
