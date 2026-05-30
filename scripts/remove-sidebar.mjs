import fs from 'fs';
import path from 'path';

const mainAppPath = path.resolve('frontend/src/app/workspace/MainApp.tsx');
let content = fs.readFileSync(mainAppPath, 'utf8');

const importStr = "import { SidebarNavigation } from './components/SidebarNavigation';\n";
content = content.replace("import { useUiStore } from './stores/useUiStore';", "import { useUiStore } from './stores/useUiStore';\n" + importStr);

const sidebarRegex = /const Sidebar = \(\) => \{[\s\S]*?(?=\n\s*const renderSettingsPanel = \(\) => \{)/;
content = content.replace(sidebarRegex, '');

content = content.replace("<Sidebar />", `<SidebarNavigation
          isDesktop={isDesktop}
          isDarkUi={isDarkUi}
          isGuestSession={isGuestSession}
          user={user}
          workspaceTabs={workspaceTabs}
          openAuthScreen={openAuthScreen}
          handleSignOut={handleSignOut}
          setScreen={setScreen}
        />`);

fs.writeFileSync(mainAppPath, content, 'utf8');
console.log("Successfully replaced Sidebar.");
