import { useState } from 'react'
import { CameraScanner } from './components/CameraScanner'
import { ManualConverter } from './components/ManualConverter'
import './App.css'

type View = 'home' | 'scan'

export default function App() {
  const [view, setView] = useState<View>('home')

  return (
    <div className={`app ${view === 'scan' ? 'app-scan' : ''}`}>
      <div className="ambient" aria-hidden="true" />

      {view === 'home' ? (
        <>
          <header className="hero">
            <p className="brand">CAMetric</p>
            <h1 className="headline">镜头对准，英制变公制</h1>
            <p className="tagline">超市标签、食谱用量、尺码标注——一眼换成千克、厘米、毫升、摄氏度。</p>
            <div className="cta-row">
              <button type="button" className="primary-btn" onClick={() => setView('scan')}>
                打开摄像头
              </button>
              <a className="ghost-btn link-btn" href="#manual">
                手动换算
              </a>
            </div>
          </header>

          <main className="below-fold">
            <section className="panel scenarios" aria-labelledby="scenarios-title">
              <h2 id="scenarios-title">适合这些场景</h2>
              <ul className="scenario-list">
                <li>
                  <strong>购物</strong>
                  <span>包装上的 oz / lb，立刻对照克与千克</span>
                </li>
                <li>
                  <strong>做菜</strong>
                  <span>杯、汤匙、华氏度，换成毫升与摄氏度</span>
                </li>
                <li>
                  <strong>尺码</strong>
                  <span>英寸、英尺标注，换成厘米更直观</span>
                </li>
              </ul>
            </section>

            <ManualConverter />
          </main>
        </>
      ) : (
        <CameraScanner active onClose={() => setView('home')} />
      )}

      <footer className="site-footer">
        <span>CAMetric</span>
        <span>纯本地 OCR · 无需账号</span>
      </footer>
    </div>
  )
}
