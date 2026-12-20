/** خطأ بصفحة وحدة ما يطفي البرنامج كله: المؤقت والشريط يبقون شغالين. */
import { Component, type ReactNode } from 'react';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import { Empty } from '@/components/ui';
import { tr } from '@/lib/i18n';

export class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="ft-page flex min-h-0 flex-1 flex-col items-center justify-center gap-4 p-6" role="alert">
        <Empty icon={<TriangleAlert size={26} />} title={tr('صار خطأ بهالصفحة')} text={tr('بياناتك محفوظة والمؤقت شغال. جرب مرة ثانية أو افتح صفحة غيرها.')} />
        <button type="button" className="ft-btn" onClick={() => this.setState({ failed: false })}>
          <RefreshCw size={15} />
          {tr('جرب مرة ثانية')}
        </button>
      </div>
    );
  }
}
