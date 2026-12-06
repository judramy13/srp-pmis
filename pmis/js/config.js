// 배포 전 값만 바꿔 주세요. (anon / publishable 키는 공개되어도 되는 키입니다. service_role 키는 절대 넣지 마세요)
window.PMIS_CONFIG = {
  SUPABASE_URL: 'https://evlimvytspymnoebifuo.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_7CYj4IhoZmHa-JsGJ4xI9g_4rnA3A6h',
  // Cloudflare Worker 알림 API (wrangler.toml 의 custom_domain)
  NOTIFY_ENDPOINT: 'https://api.srp-pmis.kr/notify',
  APP_URL: 'https://srp-pmis.kr/pmis',
  INBOUND_ADDRESS: 'inbound@srp-pmis.kr',
  // 공종 기본 목록 (등록 폼 자동완성 + 사이드바)
  DISCIPLINES: ['건축', '구조', '토목', '기계설비', '전기', '통신', '소방', '조경', 'BIM'],
  PAGE_SIZE: 20,
};
