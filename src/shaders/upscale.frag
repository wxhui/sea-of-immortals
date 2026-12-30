#version 300 es
precision highp float;

// 统一像素网格放大：整数倍时为严格最近邻；运镜过渡的非整数倍时用"锐利双线性"只柔化 1 个物理像素宽的格缝
uniform sampler2D uArt;   // 低分辨率美术帧（LINEAR 过滤）
uniform vec2 uArtSize;    // 实际使用的美术像素尺寸
uniform vec2 uTexSize;    // 帧缓冲纹理分配尺寸
uniform vec2 uOffset;     // 居中裁切偏移（物理像素）
uniform float uScale;     // 1 美术像素 = uScale 物理像素

out vec4 frag;

void main() {
  vec2 p = (gl_FragCoord.xy + uOffset) / uScale - 0.5;
  vec2 i = floor(p);
  vec2 f = clamp((fract(p) - 0.5) * uScale + 0.5, 0.0, 1.0);
  vec2 texel = clamp(i + 0.5 + f, vec2(0.5), uArtSize - 0.5);
  frag = vec4(texture(uArt, texel / uTexSize).rgb, 1.0);
}
