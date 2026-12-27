// Só o que o Xadrez usa do Babylon.js 9.25.0 (2,8 MB; o pacote completo tem 8,3 MB).
// O site não tem build: rode fora do repositório ao mudar de versão ou usar outra classe B.*
//   npm i @babylonjs/core@9.25.0 esbuild
//   npx esbuild babylon-entry.js --bundle --minify --format=iife --global-name=BABYLON \
//     --target=safari15.4 --outfile=babylon-xadrez.min.js
// Os módulos em ShadersWGSL (WebGPU) podem ser trocados por vazios. Destino: labs/shared/vendor/.
import '@babylonjs/core/Engines/Extensions/engine.alpha';
import '@babylonjs/core/Engines/Extensions/engine.cubeTexture';
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture';
import '@babylonjs/core/Engines/Extensions/engine.multiRender';
import '@babylonjs/core/Engines/Extensions/engine.rawTexture';
import '@babylonjs/core/Engines/Extensions/engine.readTexture';
import '@babylonjs/core/Engines/Extensions/engine.renderTarget';
import '@babylonjs/core/Engines/Extensions/engine.renderTargetTexture';
import '@babylonjs/core/Engines/Extensions/engine.renderTargetCube';
import '@babylonjs/core/Engines/Extensions/engine.uniformBuffer';
import '@babylonjs/core/Engines/Extensions/engine.dynamicBuffer';
import '@babylonjs/core/Engines/Extensions/engine.prefilteredCubeTexture';
import '@babylonjs/core/Engines/AbstractEngine/index';
import '@babylonjs/core/Culling/ray';
import '@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent';
import '@babylonjs/core/Rendering/depthRendererSceneComponent';
import '@babylonjs/core/Rendering/geometryBufferRendererSceneComponent';
import '@babylonjs/core/Rendering/prePassRendererSceneComponent';
import '@babylonjs/core/Rendering/edgesRenderer';
import '@babylonjs/core/Rendering/boundingBoxRenderer';
import '@babylonjs/core/Meshes/instancedMesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import '@babylonjs/core/Materials/Textures/baseTexture.polynomial';
import '@babylonjs/core/Animations/animatable';
import '@babylonjs/core/Helpers/sceneHelpers';
import '@babylonjs/core/Collisions/collisionCoordinator';
export { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
export { Camera } from '@babylonjs/core/Cameras/camera';
export { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
export { Vector2, Vector3, Vector4, Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector';
export { Plane } from '@babylonjs/core/Maths/math.plane';
export { Constants } from '@babylonjs/core/Engines/constants';
export { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
export { SSAO2RenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline';
export { DepthOfFieldEffectBlurLevel } from '@babylonjs/core/PostProcesses/depthOfFieldEffect';
export { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
export { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
export { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
export { Effect } from '@babylonjs/core/Materials/effect';
export { Engine } from '@babylonjs/core/Engines/engine';
export { Scene } from '@babylonjs/core/scene';
export { Texture } from '@babylonjs/core/Materials/Textures/texture';
export { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
export { HDRFiltering } from '@babylonjs/core/Materials/Textures/Filtering/hdrFiltering';
export { HDRCubeTexture } from '@babylonjs/core/Materials/Textures/hdrCubeTexture';
export { MirrorTexture } from '@babylonjs/core/Materials/Textures/mirrorTexture';
export { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
export { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
export { Material } from '@babylonjs/core/Materials/material';
export { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
export { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
export { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
export { Mesh } from '@babylonjs/core/Meshes/mesh';
export { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
export { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
export { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
export { PhotoDome } from '@babylonjs/core/Helpers/photoDome';
export { Logger } from '@babylonjs/core/Misc/logger';
