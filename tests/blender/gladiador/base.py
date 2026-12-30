import bpy,sys,os,shutil,importlib
W=os.environ['VIA_WORK']
def mpfb():
    d=os.path.join(bpy.utils.user_resource('EXTENSIONS',path='user_default',create=True),'mpfb')
    if not os.path.exists(d): shutil.copytree(W+'/mpfb',d)
    bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
    return importlib.import_module('bl_ext.user_default.mpfb.services.humanservice').HumanService, importlib.import_module('bl_ext.user_default.mpfb.services.targetservice').TargetService
