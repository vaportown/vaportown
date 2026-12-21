# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
"""WGS84 tangent plane shared with region/coordinates.ts. X east, Z south."""
try:
    from numpy import sin, cos, sqrt, arctan2 as atan2, pi
except ImportError:
    from math import sin, cos, sqrt, atan2, pi

A = 6378137.
B2 = (1 - 1 / 298.257223563)**2
RAD = pi/180
C, S = cos(37.8*RAD), sin(37.8*RAD)
N = A / sqrt(C*C + B2*S*S)
R, H = N*C, N*B2*S

def project(lon, lat):
    a, b = (lon+122.4)*RAD, lat*RAD
    c, s = cos(b), sin(b)
    n = A / sqrt(c*c + B2*s*s)
    return n*c*sin(a), S*(n*c*cos(a)-R) - C*(n*B2*s-H)

def inverse(x, z):
    r, h = R+S*z, H-C*z
    k = C*C+S*S/B2
    d = C*r+S*h/B2
    y = (sqrt(d*d-k*(x*x+r*r+h*h/B2-A*A))-d)/k
    r, h = r+C*y, h+S*y
    return atan2(x, r)/RAD-122.4, atan2(h, B2*sqrt(x*x+r*r))/RAD
