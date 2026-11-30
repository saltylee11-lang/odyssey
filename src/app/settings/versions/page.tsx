import { PageHeader } from "@/components/ui/PageHeader";
import styles from "../settings.module.css";

export const metadata = { title: "版本记录 · 奥德赛" };

const releases = [
  ["0.6.1", "云图按词频从中心向外排布，指向词语会浮起放大。航海日志的书写区随内容长高，暂存提示移到时间戳左侧，日记段落间也多留了一点空白。"],
  ["0.6.0", "航海日志会在本机暂存草稿。点开日记可以修改正文、和 AI 聊聊，或在同一天再写一条。调整了书写光标与阅读行距，时间轴新增距今天数。"],
  ["0.5.0", "「当下」显示当前地球时。航海日志支持插入时间戳，手机底部导航避开了网站徽标。"],
  ["0.4.0", "时间轴标出整百、整千天和节气、节假日、调休与生日。设置里可以把日记本推荐给朋友。"],
  ["0.3.3", "加快「当下」和时间轴的打开速度，按选中的日期读取日记。"],
  ["0.3.2", "改善大尺寸、细节较多的照片生成头像时的兼容性。"],
  ["0.3.1", "调整日记详情页的编辑与保存，避免同时操作时重复提交。"],
  ["0.3.0", "重新整理设置页，可更换头像、管理 AI 密钥，以及导入和导出日记。"],
  ["0.2.0.7", "修复深入对话读取密钥的问题。此后这一系列陆续加入月海封面、航海图与 iBetter 记录导入。"],
  ["0.2.0.4", "调整导航字号，同步设置页的版本号。"],
  ["0.2.0.3", "手机底部导航上移，放大文字并留出边距。"],
  ["0.2.0.2", "底部导航改用文字，简化页面返回操作。"],
  ["0.2.0.1", "统一手机导航外观，为页面底部留出空间。"],
  ["0.2.0.0", "承接早期 v2.0 的云端日记、时间轴与 AI 引导记录，开始使用新的版本编号。"],
];

export default function VersionsPage() {
  return <main className={styles.page}>
    <PageHeader title="版本记录" backHref="/settings" backLabel="返回设置" />
    <ol className={styles.releases}>{releases.map(([version, note]) =>
      <li key={version} className={styles.release}><h2>v{version}</h2><p>{note}</p></li>
    )}</ol>
  </main>;
}
