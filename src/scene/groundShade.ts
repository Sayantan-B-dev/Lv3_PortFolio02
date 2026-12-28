import {
  CanvasTexture, Matrix4, RepeatWrapping, Vector3,
  type InstancedMesh, type MeshStandardMaterial,
} from "three";
import { GLOBE_RADIUS } from "@/content/road";

export function createShadeMap() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.flipY = false;
  return texture;
}

// Bake the static footprints once per scenery load. Longitude wraps at the seam.
export function paintShade(texture: CanvasTexture, meshes: InstancedMesh[]) {
  const canvas = texture.image as HTMLCanvasElement;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const matrix = new Matrix4();
  const root = new Vector3();
  const east = new Vector3();
  const north = new Vector3();
  const sun = new Vector3(78, 58, -42).normalize();
  const pixels = canvas.width / (2 * Math.PI * GLOBE_RADIUS);
  for (const mesh of meshes) {
    const size = mesh.userData.footprint as Vector3 | undefined;
    if (!size) continue;
    const tree = mesh.userData.isTree;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      root.setFromMatrixPosition(matrix).normalize();
      const longitude = Math.atan2(root.x, root.z);
      const latitude = Math.asin(root.y);
      east.set(Math.cos(longitude), 0, -Math.sin(longitude));
      north.crossVectors(root, east);
      const scale = matrix.getMaxScaleOnAxis();
      const width = Math.max(size.x, size.z) * scale;
      const reach = Math.min(size.y * scale * 0.65, 7);
      const x = canvas.width * (0.5 + longitude / (2 * Math.PI));
      const y = canvas.height * (0.5 - latitude / Math.PI);
      const radius = tree ? Math.max(1.05, width * 0.51) : width * 0.59;
      for (const shift of [-canvas.width, 0, canvas.width]) {
        ctx.save();
        ctx.translate(x + shift, y);
        ctx.scale(pixels / Math.max(0.15, Math.cos(latitude)), pixels);
        if (tree) {
          const contact = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.95);
          contact.addColorStop(0, "rgba(0,0,0,0.97)");
          contact.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = contact;
          ctx.fillRect(-1, -1, 2, 2);
          ctx.lineWidth = 0.24;
          ctx.strokeStyle = "rgba(0,0,0,0.78)";
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-east.dot(sun) * reach, north.dot(sun) * reach);
          ctx.stroke();
        }
        for (let step = 0; step <= 4; step++) {
          const t = step / 4;
          const dx = -east.dot(sun) * reach * t;
          const dy = north.dot(sun) * reach * t;
          ctx.fillStyle = tree ? "rgba(0,0,0,0.32)" : "rgba(0,0,0,0.19)";
          if (tree) {
            ctx.beginPath();
            for (let lobe = 0; lobe < 9; lobe++) {
              const angle = lobe * Math.PI * 2 / 9;
              const extent = radius * (0.5 + t * 0.55) * (1 + 0.17 * Math.sin(5 * lobe + i));
              ctx.lineTo(dx + extent * Math.cos(angle), dy + extent * Math.sin(angle));
            }
            ctx.fill();
          } else {
            ctx.fillRect(dx - radius, dy - radius, radius * 2, radius * 2);
          }
        }
        ctx.restore();
      }
    }
  }
  ctx.filter = "blur(1.25px)";
  ctx.globalCompositeOperation = "copy";
  ctx.drawImage(canvas, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.filter = "none";
  texture.needsUpdate = true;
}

export function receiveShade(material: MeshStandardMaterial, texture: CanvasTexture) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.groundShade = { value: texture };
    shader.vertexShader = "attribute vec2 groundUV; varying vec2 shadeUV;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      shadeUV = groundUV;`,
    );
    shader.fragmentShader = "uniform sampler2D groundShade; varying vec2 shadeUV;\n" +
      shader.fragmentShader.replace("#include <opaque_fragment>", `
        outgoingLight *= 1. - texture2D(groundShade, shadeUV).a * vec3(.85, .8, .7);
        #include <opaque_fragment>
      `);
  };
}
