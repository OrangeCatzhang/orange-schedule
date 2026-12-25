// App menus supply the native Edit responder chain used by macOS text fields.
// The same actions are also available from the menu bar item when the window is hidden.
function macMenu({ t, showMain, openWidget, newTask, settings }) {
  return [
    { label: t('橙子日程'), submenu: [
      { role: 'about' }, { type: 'separator' },
      { id: 'settings', label: t('设置与备份') + '…', accelerator: 'Cmd+,', click: settings },
      { type: 'separator' }, { role: 'services' }, { type: 'separator' },
      { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' },
      { role: 'quit' }
    ] },
    { label: t('文件'), submenu: [
      { id: 'new-task', label: t('新建计划'), accelerator: 'Cmd+N', click: newTask },
      { id: 'open-widget', label: t('桌面便签'), click: openWidget },
      { type: 'separator' }, { role: 'close' }
    ] },
    { role: 'editMenu', label: t('编辑') },
    { label: t('窗口'), role: 'windowMenu', submenu: [
      { role: 'minimize' }, { role: 'zoom' }, { role: 'togglefullscreen' },
      { type: 'separator' }, { id: 'open-main', label: t('打开橙子日程'), click: showMain },
      { role: 'front' }
    ] }
  ];
}

module.exports = { macMenu };
