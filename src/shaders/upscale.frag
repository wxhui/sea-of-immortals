#version 300 es
precision highp float;

// 统一像素网格放大 + 高清柔和大气光晕层（彻底告别像素层同心硬环与棋盘噪点！）
uniform sampler2D uArt;      // 低分辨率美术帧（LINEAR 过滤）
uniform vec2 uArtSize;       // 实际使用的美术像素尺寸
uniform vec2 uTexSize;       // 帧缓冲纹理分配尺寸
uniform vec2 uOffset;        // 居中裁切偏移（物理像素）
uniform float uScale;        // 1 美术像素 = uScale 物理像素
uniform vec2 uRes;           // 屏幕物理分辨率
uniform vec4 uSunHalo;       // xy: 日月屏幕 UV(top=0), z: 半径, w: 强度
uniform vec3 uSunHaloCol;    // 日月光晕色
uniform vec4 uFireHalo;      // xy: 船灯屏幕 UV(top=0), z: 半径, w: 强度
uniform vec3 uFireHaloCol;   // 槎首灵灯光晕色（随灵灯品阶实时蜕变）

out vec4 frag;

void main() {
  vec2 p = (gl_FragCoord.xy + uOffset) / uScale - 0.5;
  vec2 i = floor(p);
  vec2 f = clamp((fract(p) - 0.5) * uScale + 0.5, 0.0, 1.0);
  vec2 texel = clamp(i + 0.5 + f, vec2(0.5), uArtSize - 0.5);
  vec3 col = texture(uArt, texel / uTexSize).rgb;

  // 高清细腻大气柔光（只在物理像素层叠加，完全无环带、无棋盘噪点）
  vec2 suv = gl_FragCoord.xy / uRes;
  suv.y = 1.0 - suv.y;
  float aspect = uRes.x / max(1.0, uRes.y);

  if (uSunHalo.w > 0.005) {
    vec2 ds = suv - uSunHalo.xy;
    ds.x *= aspect;
    float d = length(ds);
    float r = max(0.018, uSunHalo.z);
    // 太阳暖阳带水平朝霞微散射，月亮仅柔和圆形清辉
    float isWarmSun = step(uSunHaloCol.b * 1.15, uSunHaloCol.r);
    float dHoriz = length(vec2(ds.x * 0.42, ds.y * 1.35));
    float g = exp(-d / (r * 1.9)) * 0.26 + exp(-d / (r * 5.2)) * 0.13
            + isWarmSun * exp(-dHoriz / (r * 3.8)) * 0.12;
    col += uSunHaloCol * g * uSunHalo.w;
  }

  if (uFireHalo.w > 0.005) {
    vec2 df = suv - uFireHalo.xy;
    df.x *= aspect;
    float d = length(df);
    float r = max(0.02, uFireHalo.z);
    float g = exp(-d / (r * 1.1)) * 0.34 + exp(-d / (r * 3.0)) * 0.14;
    col += uFireHaloCol * g * uFireHalo.w;
  }

  frag = vec4(clamp(col, 0.0, 1.0), 1.0);
}
