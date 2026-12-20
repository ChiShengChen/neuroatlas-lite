"""Write three seconds of artificial data in the V66 100 Hz stream format."""
import math
import sys
import time

if __name__ == '__main__':
    for i in range(300):
        x = [6 * math.sin(2 * math.pi * (7+j/4) * i/100 + .5*j) for j in range(17)]
        print(i, int(i in (20,120,220)), *(f"{v:.5f}" for v in x), sep=",", flush=True)
        if '--paced' in sys.argv:
            time.sleep(.01)
