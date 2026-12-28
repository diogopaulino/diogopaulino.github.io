"""Denoise de lightmap com a OIDN que acompanha o bpy (filtro RT em HDR; os pesos de lightmap não vêm no pacote), via ctypes."""
import ctypes as C, glob, os, numpy as np
def clean(a):
    import bpy
    d=next(p for p in glob.glob(bpy.__file__.split('/5.')[0]+'/lib/libOpenImageDenoise.so.2',recursive=True)); L=C.CDLL(d,C.RTLD_GLOBAL)
    P,S=C.c_void_p,C.c_size_t
    L.oidnNewDevice.restype=P; L.oidnNewDevice.argtypes=[C.c_int]; L.oidnCommitDevice.argtypes=[P]
    L.oidnNewFilter.restype=P; L.oidnNewFilter.argtypes=[P,C.c_char_p]
    L.oidnSetSharedFilterImage.argtypes=[P,C.c_char_p,P,C.c_int,S,S,S,S,S]
    L.oidnCommitFilter.argtypes=[P]; L.oidnExecuteFilter.argtypes=[P]; L.oidnGetDeviceError.argtypes=[P,C.POINTER(C.c_char_p)]; L.oidnGetDeviceError.restype=C.c_int
    a=np.ascontiguousarray(a,np.float32); out=np.zeros_like(a); h,w=a.shape[:2]
    dev=L.oidnNewDevice(1); L.oidnCommitDevice(dev); f=L.oidnNewFilter(dev,b'RT'); L.oidnSetFilterBool.argtypes=[P,C.c_char_p,C.c_bool]; L.oidnSetFilterBool(f,b'hdr',True)
    L.oidnSetSharedFilterImage(f,b'color',a.ctypes.data,3,w,h,0,0,0); L.oidnSetSharedFilterImage(f,b'output',out.ctypes.data,3,w,h,0,0,0)
    L.oidnCommitFilter(f); L.oidnExecuteFilter(f); e=C.c_char_p(); c=L.oidnGetDeviceError(dev,C.byref(e))
    if c: raise RuntimeError(e.value)
    return out
