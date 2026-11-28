"""Client package setup and compatibility fixes for third-party libraries."""

# PyIFS currently calls math.isnan() without importing math in InfFS.py.
# Expose math in that module so both the ECG and metadata clients can use it.
import importlib
import math

_pyifs_inf_fs = importlib.import_module("PyIFS.InfFS")
_pyifs_inf_fs.math = math
