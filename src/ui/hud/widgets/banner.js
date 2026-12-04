// 屏幕横幅（波次开始/清场/Boss/阵亡）与短提示；两者各自计时淡出。
export function createBannerWidget(el) {
  let bannerT = 0;
  let toastT = 0;

  return {
    banner(main, sub = "", kind = "wave") {
      const b = el.banner;
      el.bannerMain.textContent = main;
      el.bannerSub.textContent = sub;
      b.className = "banner " + kind;
      void b.offsetWidth; // 重启入场动画
      b.classList.add("show");
      bannerT = 2.4;
    },
    toast(text) {
      el.toast.textContent = text;
      el.toast.classList.add("show");
      toastT = 1.4;
    },
    update(model, dt) {
      if (bannerT > 0) {
        bannerT -= dt;
        if (bannerT <= 0) el.banner.classList.remove("show");
      }
      if (toastT > 0) {
        toastT -= dt;
        if (toastT <= 0) el.toast.classList.remove("show");
      }
    }
  };
}
