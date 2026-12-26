import {
  matchingUiLocale,
  type UiLocaleId
} from '../shared/ui-locale-matching';

export type TrayPowerLabelState = 'battery' | 'charging' | 'external-power';

export type TrayLocaleLabels = {
  gamePrefix: string;
  personaPrefix: string;
  quietMode: string;
  desktopMode: string;
  gameMode: string;
  hardwareProfile: string;
  pcWindows: string;
  steamDeckDock: string;
  openApp: (appName: string) => string;
  quit: string;
};

type MainLocaleMessages = {
  tray: TrayLocaleLabels;
  tooltip: {
    charging: string;
    externalPower: string;
    chargingSuffix: string;
    externalPowerSuffix: string;
  };
  toast: {
    connected: string;
    connectedBattery: (battery: string) => string;
    disconnected: string;
    batteryLow: (battery: string) => string;
    charging: string;
    chargingBattery: (battery: string) => string;
    fullyCharged: string;
    fullyChargedBattery: (battery: string) => string;
    chargingStopped: string;
    chargingStoppedBattery: (battery: string) => string;
    batteryUnavailable: string;
    batteryLevel: (battery: string) => string;
    micMuted: string;
    micUnmuted: string;
    notificationsWorking: string;
    restoredDefaultProfile: string;
    gameProfileActive: (name: string) => string;
    switchedPersona: (mode: string) => string;
    hardwareSteamDeckDock: string;
    hardwarePcWindows: string;
    stateCharging: string;
    stateExternalPower: string;
  };
};

const MESSAGES: Record<UiLocaleId, MainLocaleMessages> = {
  en: {
    tray: {
      gamePrefix: 'Game',
      personaPrefix: 'Persona',
      quietMode: 'Quiet Mode (Audio Off)',
      desktopMode: 'Desktop Mode (Quiet + Dim LED)',
      gameMode: 'Game Mode (Balanced)',
      hardwareProfile: 'Hardware Profile',
      pcWindows: 'PC Windows',
      steamDeckDock: 'Steam Deck Dock',
      openApp: (appName) => `Open ${appName}`,
      quit: 'Quit'
    },
    tooltip: {
      charging: 'Charging',
      externalPower: 'Connected to power',
      chargingSuffix: '(charging)',
      externalPowerSuffix: '(connected to power)'
    },
    toast: {
      connected: 'Controller connected',
      connectedBattery: (b) => `Controller connected \u2014 battery ${b}`,
      disconnected: 'Controller disconnected',
      batteryLow: (b) => `Controller battery low: ${b}`,
      charging: 'Controller charging',
      chargingBattery: (b) => `Controller charging \u2014 battery ${b}`,
      fullyCharged: 'Controller fully charged',
      fullyChargedBattery: (b) => `Controller fully charged \u2014 battery ${b}`,
      chargingStopped: 'Controller charging stopped',
      chargingStoppedBattery: (b) => `Controller charging stopped \u2014 battery ${b}`,
      batteryUnavailable: 'Controller battery level is not available yet',
      batteryLevel: (b) => `Controller battery: ${b}`,
      micMuted: 'Controller mic muted',
      micUnmuted: 'Controller mic unmuted',
      notificationsWorking: 'Notifications are working.',
      restoredDefaultProfile: 'Restored default controller profile',
      gameProfileActive: (n) => `Game profile active: ${n}`,
      switchedPersona: (m) => `Switched to ${m} mode`,
      hardwareSteamDeckDock: 'Hardware profile: Steam Deck Dock (Audio Off)',
      hardwarePcWindows: 'Hardware profile: PC Windows (Speaker DSP)',
      stateCharging: '(charging)',
      stateExternalPower: '(connected to power)'
    }
  },
  fr: {
    tray: {
      gamePrefix: 'Jeu',
      personaPrefix: 'Persona',
      quietMode: 'Mode Silencieux (Audio Off)',
      desktopMode: 'Mode Bureau (Silencieux + LED faible)',
      gameMode: 'Mode Jeu (Équilibré)',
      hardwareProfile: 'Profil mat\u00e9riel',
      pcWindows: 'PC Windows',
      steamDeckDock: 'Steam Deck Dock',
      openApp: (appName) => `Ouvrir ${appName}`,
      quit: 'Quitter'
    },
    tooltip: {
      charging: 'En charge',
      externalPower: 'Branch\u00e9e sur secteur',
      chargingSuffix: '(en charge)',
      externalPowerSuffix: '(branch\u00e9e)'
    },
    toast: {
      connected: 'Manette connect\u00e9e',
      connectedBattery: (b) => `Manette connect\u00e9e \u2014 batterie ${b}`,
      disconnected: 'Manette d\u00e9connect\u00e9e',
      batteryLow: (b) => `Batterie manette faible : ${b}`,
      charging: 'Manette en charge',
      chargingBattery: (b) => `Manette en charge \u2014 batterie ${b}`,
      fullyCharged: 'Charge de la manette termin\u00e9e',
      fullyChargedBattery: (b) => `Charge de la manette termin\u00e9e \u2014 batterie ${b}`,
      chargingStopped: 'Manette d\u00e9branch\u00e9e du chargeur',
      chargingStoppedBattery: (b) => `Manette d\u00e9branch\u00e9e du chargeur \u2014 batterie ${b}`,
      batteryUnavailable: 'Niveau de batterie indisponible pour le moment',
      batteryLevel: (b) => `Batterie manette : ${b}`,
      micMuted: 'Micro manette coup\u00e9',
      micUnmuted: 'Micro manette activ\u00e9',
      notificationsWorking: 'Les notifications fonctionnent.',
      restoredDefaultProfile: 'Profil par d\u00e9faut restaur\u00e9',
      gameProfileActive: (n) => `Profil de jeu actif : ${n}`,
      switchedPersona: (m) => `Passage en mode ${m}`,
      hardwareSteamDeckDock: 'Profil mat\u00e9riel : Steam Deck Dock (Audio Off)',
      hardwarePcWindows: 'Profil mat\u00e9riel : PC Windows (Speaker DSP)',
      stateCharging: '(en charge)',
      stateExternalPower: '(branch\u00e9e)'
    }
  },
  'es-ES': {
    tray: {
      gamePrefix: 'Juego',
      personaPrefix: 'Persona',
      quietMode: 'Modo silencioso (Audio Off)',
      desktopMode: 'Modo escritorio (Silencioso + LED tenue)',
      gameMode: 'Modo juego (Equilibrado)',
      hardwareProfile: 'Perfil de hardware',
      pcWindows: 'PC Windows',
      steamDeckDock: 'Steam Deck Dock',
      openApp: (appName) => `Abrir ${appName}`,
      quit: 'Salir'
    },
    tooltip: {
      charging: 'Cargando',
      externalPower: 'Conectado a la corriente',
      chargingSuffix: '(cargando)',
      externalPowerSuffix: '(conectado a la corriente)'
    },
    toast: {
      connected: 'Mando conectado',
      connectedBattery: (b) => `Mando conectado \u2014 bater\u00eda ${b}`,
      disconnected: 'Mando desconectado',
      batteryLow: (b) => `Bater\u00eda baja del mando: ${b}`,
      charging: 'Mando cargando',
      chargingBattery: (b) => `Mando cargando \u2014 bater\u00eda ${b}`,
      fullyCharged: 'Carga del mando completada',
      fullyChargedBattery: (b) => `Carga del mando completada \u2014 bater\u00eda ${b}`,
      chargingStopped: 'Mando desconectado del cargador',
      chargingStoppedBattery: (b) => `Mando desconectado del cargador \u2014 bater\u00eda ${b}`,
      batteryUnavailable: 'El nivel de bater\u00eda del mando a\u00fan no est\u00e1 disponible',
      batteryLevel: (b) => `Bater\u00eda del mando: ${b}`,
      micMuted: 'Micr\u00f3fono del mando silenciado',
      micUnmuted: 'Micr\u00f3fono del mando activado',
      notificationsWorking: 'Las notificaciones funcionan.',
      restoredDefaultProfile: 'Perfil predeterminado del mando restaurado',
      gameProfileActive: (n) => `Perfil de juego activo: ${n}`,
      switchedPersona: (m) => `Cambiado al modo ${m}`,
      hardwareSteamDeckDock: 'Perfil de hardware: Steam Deck Dock (Audio Off)',
      hardwarePcWindows: 'Perfil de hardware: PC Windows (Speaker DSP)',
      stateCharging: '(cargando)',
      stateExternalPower: '(conectado a la corriente)'
    }
  },
  'es-419': {
    tray: {
      gamePrefix: 'Juego',
      personaPrefix: 'Persona',
      quietMode: 'Modo silencioso (Audio Off)',
      desktopMode: 'Modo escritorio (Silencioso + LED tenue)',
      gameMode: 'Modo juego (Equilibrado)',
      hardwareProfile: 'Perfil de hardware',
      pcWindows: 'PC Windows',
      steamDeckDock: 'Steam Deck Dock',
      openApp: (appName) => `Abrir ${appName}`,
      quit: 'Salir'
    },
    tooltip: {
      charging: 'Cargando',
      externalPower: 'Conectado a la energ\u00eda',
      chargingSuffix: '(cargando)',
      externalPowerSuffix: '(conectado a la energ\u00eda)'
    },
    toast: {
      connected: 'Control conectado',
      connectedBattery: (b) => `Control conectado \u2014 bater\u00eda ${b}`,
      disconnected: 'Control desconectado',
      batteryLow: (b) => `Bater\u00eda baja del control: ${b}`,
      charging: 'Control cargando',
      chargingBattery: (b) => `Control cargando \u2014 bater\u00eda ${b}`,
      fullyCharged: 'Carga del control completada',
      fullyChargedBattery: (b) => `Carga del control completada \u2014 bater\u00eda ${b}`,
      chargingStopped: 'Control desconectado del cargador',
      chargingStoppedBattery: (b) => `Control desconectado del cargador \u2014 bater\u00eda ${b}`,
      batteryUnavailable: 'El nivel de bater\u00eda del control a\u00fan no est\u00e1 disponible',
      batteryLevel: (b) => `Bater\u00eda del control: ${b}`,
      micMuted: 'Micr\u00f3fono del control silenciado',
      micUnmuted: 'Micr\u00f3fono del control activado',
      notificationsWorking: 'Las notificaciones funcionan.',
      restoredDefaultProfile: 'Perfil predeterminado del control restaurado',
      gameProfileActive: (n) => `Perfil de juego activo: ${n}`,
      switchedPersona: (m) => `Cambiado al modo ${m}`,
      hardwareSteamDeckDock: 'Perfil de hardware: Steam Deck Dock (Audio Off)',
      hardwarePcWindows: 'Perfil de hardware: PC Windows (Speaker DSP)',
      stateCharging: '(cargando)',
      stateExternalPower: '(conectado a la energ\u00eda)'
    }
  },
  'pt-BR': {
    tray: {
      gamePrefix: 'Jogo',
      personaPrefix: 'Persona',
      quietMode: 'Modo silencioso (Audio Off)',
      desktopMode: 'Modo área de trabalho (Silencioso + LED fraco)',
      gameMode: 'Modo jogo (Equilibrado)',
      hardwareProfile: 'Perfil de hardware',
      pcWindows: 'PC Windows',
      steamDeckDock: 'Steam Deck Dock',
      openApp: (appName) => `Abrir ${appName}`,
      quit: 'Sair'
    },
    tooltip: {
      charging: 'Carregando',
      externalPower: 'Conectado \u00e0 energia',
      chargingSuffix: '(carregando)',
      externalPowerSuffix: '(conectado \u00e0 energia)'
    },
    toast: {
      connected: 'Controle conectado',
      connectedBattery: (b) => `Controle conectado \u2014 bateria ${b}`,
      disconnected: 'Controle desconectado',
      batteryLow: (b) => `Bateria fraca do controle: ${b}`,
      charging: 'Controle carregando',
      chargingBattery: (b) => `Controle carregando \u2014 bateria ${b}`,
      fullyCharged: 'Carga do controle conclu\u00edda',
      fullyChargedBattery: (b) => `Carga do controle conclu\u00edda \u2014 bateria ${b}`,
      chargingStopped: 'Controle desconectado do carregador',
      chargingStoppedBattery: (b) => `Controle desconectado do carregador \u2014 bateria ${b}`,
      batteryUnavailable: 'N\u00edvel de bateria do controle ainda indispon\u00edvel',
      batteryLevel: (b) => `Bateria do controle: ${b}`,
      micMuted: 'Microfone do controle silenciado',
      micUnmuted: 'Microfone do controle ativado',
      notificationsWorking: 'As notifica\u00e7\u00f5es est\u00e3o funcionando.',
      restoredDefaultProfile: 'Perfil padr\u00e3o do controle restaurado',
      gameProfileActive: (n) => `Perfil de jogo ativo: ${n}`,
      switchedPersona: (m) => `Alternado para o modo ${m}`,
      hardwareSteamDeckDock: 'Perfil de hardware: Steam Deck Dock (Audio Off)',
      hardwarePcWindows: 'Perfil de hardware: PC Windows (Speaker DSP)',
      stateCharging: '(carregando)',
      stateExternalPower: '(conectado \u00e0 energia)'
    }
  },
  it: {
    tray: {
      gamePrefix: 'Gioco',
      personaPrefix: 'Persona',
      quietMode: 'Modalit\u00e0 silenziosa (Audio Off)',
      desktopMode: 'Modalit\u00e0 desktop (Silenzioso + LED bassa)',
      gameMode: 'Modalit\u00e0 gioco (Bilanciata)',
      hardwareProfile: 'Profilo hardware',
      pcWindows: 'PC Windows',
      steamDeckDock: 'Steam Deck Dock',
      openApp: (appName) => `Apri ${appName}`,
      quit: 'Esci'
    },
    tooltip: {
      charging: 'In carica',
      externalPower: 'Collegato all\u2019alimentazione',
      chargingSuffix: '(in carica)',
      externalPowerSuffix: '(alimentato)'
    },
    toast: {
      connected: 'Controller connesso',
      connectedBattery: (b) => `Controller connesso \u2014 batteria ${b}`,
      disconnected: 'Controller disconnesso',
      batteryLow: (b) => `Batteria del controller scarica: ${b}`,
      charging: 'Controller in carica',
      chargingBattery: (b) => `Controller in carica \u2014 batteria ${b}`,
      fullyCharged: 'Ricarica del controller completata',
      fullyChargedBattery: (b) => `Ricarica del controller completata \u2014 batteria ${b}`,
      chargingStopped: 'Controller scollegato dalla carica',
      chargingStoppedBattery: (b) => `Controller scollegato dalla carica \u2014 batteria ${b}`,
      batteryUnavailable: 'Livello batteria del controller non ancora disponibile',
      batteryLevel: (b) => `Batteria controller: ${b}`,
      micMuted: 'Microfono del controller disattivato',
      micUnmuted: 'Microfono del controller attivato',
      notificationsWorking: 'Le notifiche funzionano.',
      restoredDefaultProfile: 'Profilo predefinito del controller ripristinato',
      gameProfileActive: (n) => `Profilo di gioco attivo: ${n}`,
      switchedPersona: (m) => `Passato alla modalit\u00e0 ${m}`,
      hardwareSteamDeckDock: 'Profilo hardware: Steam Deck Dock (Audio Off)',
      hardwarePcWindows: 'Profilo hardware: PC Windows (Speaker DSP)',
      stateCharging: '(in carica)',
      stateExternalPower: '(alimentato)'
    }
  },
  pl: {
    tray: {
      gamePrefix: 'Gra',
      personaPrefix: 'Persona',
      quietMode: 'Tryb cichy (Audio Off)',
      desktopMode: 'Tryb pulpitu (Cichy + przyciemniona LED)',
      gameMode: 'Tryb gry (Zrównoważony)',
      hardwareProfile: 'Profil sprz\u0119towy',
      pcWindows: 'PC Windows',
      steamDeckDock: 'Steam Deck Dock',
      openApp: (appName) => `Otw\u00f3rz ${appName}`,
      quit: 'Zamknij'
    },
    tooltip: {
      charging: '\u0141adowanie',
      externalPower: 'Pod\u0142\u0105czony do zasilania',
      chargingSuffix: '(\u0142adowanie)',
      externalPowerSuffix: '(zasilanie)'
    },
    toast: {
      connected: 'Kontroler po\u0142\u0105czony',
      connectedBattery: (b) => `Kontroler po\u0142\u0105czony \u2014 bateria ${b}`,
      disconnected: 'Kontroler roz\u0142\u0105czony',
      batteryLow: (b) => `Niski poziom baterii kontrolera: ${b}`,
      charging: 'Kontroler si\u0119 \u0142aduje',
      chargingBattery: (b) => `Kontroler si\u0119 \u0142aduje \u2014 bateria ${b}`,
      fullyCharged: '\u0141adowanie kontrolera zako\u0144czone',
      fullyChargedBattery: (b) => `\u0141adowanie kontrolera zako\u0144czone \u2014 bateria ${b}`,
      chargingStopped: 'Kontroler od\u0142\u0105czony od \u0142adowarki',
      chargingStoppedBattery: (b) => `Kontroler od\u0142\u0105czony od \u0142adowarki \u2014 bateria ${b}`,
      batteryUnavailable: 'Poziom baterii kontrolera nie jest jeszcze dost\u0119pny',
      batteryLevel: (b) => `Bateria kontrolera: ${b}`,
      micMuted: 'Mikrofon kontrolera wyciszony',
      micUnmuted: 'Mikrofon kontrolera w\u0142\u0105czony',
      notificationsWorking: 'Powiadomienia dzia\u0142aj\u0105.',
      restoredDefaultProfile: 'Przywr\u00f3cono domy\u015blny profil kontrolera',
      gameProfileActive: (n) => `Aktywny profil gry: ${n}`,
      switchedPersona: (m) => `Prze\u0142\u0105czono na tryb ${m}`,
      hardwareSteamDeckDock: 'Profil sprz\u0119towy: Steam Deck Dock (Audio Off)',
      hardwarePcWindows: 'Profil sprz\u0119towy: PC Windows (Speaker DSP)',
      stateCharging: '(\u0142adowanie)',
      stateExternalPower: '(zasilanie)'
    }
  },
  ko: {
    tray: {
      gamePrefix: '\uac8c\uc784',
      personaPrefix: '\ud398\ub974\uc18c\ub098',
      quietMode: '\ubb34\uc74c \ubaa8\ub4dc (Audio Off)',
      desktopMode: '데스크톱 모드 (무음 + 약한 LED)',
      gameMode: '게임 모드 (균형)',
      hardwareProfile: '\ud558\ub4dc\uc6e8\uc5b4 \ud504\ub85c\ud544',
      pcWindows: 'PC Windows',
      steamDeckDock: 'Steam Deck Dock',
      openApp: (appName) => `${appName} \uc5f4\uae30`,
      quit: '\uc885\ub8cc'
    },
    tooltip: {
      charging: '\ucda9\uc804 \uc911',
      externalPower: '\uc804\uc6d0 \uc5f0\uacb0\ub428',
      chargingSuffix: '(\ucda9\uc804 \uc911)',
      externalPowerSuffix: '(\uc804\uc6d0 \uc5f0\uacb0\ub428)'
    },
    toast: {
      connected: '\ucee8\ud2b8\ub864\ub7ec \uc5f0\uacb0\ub428',
      connectedBattery: (b) => `\ucee8\ud2b8\ub864\ub7ec \uc5f0\uacb0\ub428 \u2014 \ubc30\ud130\ub9ac ${b}`,
      disconnected: '\ucee8\ud2b8\ub864\ub7ec \uc5f0\uacb0 \ud574\uc81c\ub428',
      batteryLow: (b) => `\ucee8\ud2b8\ub864\ub7ec \ubc30\ud130\ub9ac \ubd80\uc871: ${b}`,
      charging: '\ucee8\ud2b8\ub864\ub7ec \ucda9\uc804 \uc911',
      chargingBattery: (b) => `\ucee8\ud2b8\ub864\ub7ec \ucda9\uc804 \uc911 \u2014 \ubc30\ud130\ub9ac ${b}`,
      fullyCharged: '\ucee8\ud2b8\ub864\ub7ec \ucda9\uc804 \uc644\ub8cc',
      fullyChargedBattery: (b) => `\ucee8\ud2b8\ub864\ub7ec \ucda9\uc804 \uc644\ub8cc \u2014 \ubc30\ud130\ub9ac ${b}`,
      chargingStopped: '\ucee8\ud2b8\ub864\ub7ec \ucda9\uc804 \uc911\ub2e8\ub428',
      chargingStoppedBattery: (b) => `\ucee8\ud2b8\ub864\ub7ec \ucda9\uc804 \uc911\ub2e8\ub428 \u2014 \ubc30\ud130\ub9ac ${b}`,
      batteryUnavailable: '\ubc30\ud130\ub9ac \uc794\ub7c9\uc744 \uc544\uc9c1 \ud655\uc778\ud560 \uc218 \uc5c6\uc2b5\ub2c8\ub2e4',
      batteryLevel: (b) => `\ucee8\ud2b8\ub864\ub7ec \ubc30\ud130\ub9ac: ${b}`,
      micMuted: '\ucee8\ud2b8\ub864\ub7ec \ub9c8\uc774\ud06c \uc74c\uc18c\uac70\ub428',
      micUnmuted: '\ucee8\ud2b8\ub864\ub7ec \ub9c8\uc774\ud06c \uc74c\uc18c\uac70 \ud574\uc81c\ub428',
      notificationsWorking: '\uc54c\ub9bc\uc774 \uc815\uc0c1 \uc791\ub3d9\ud569\ub2c8\ub2e4.',
      restoredDefaultProfile: '\uae30\ubcf8 \ucee8\ud2b8\ub864\ub7ec \ud504\ub85c\ud544\uc774 \ubcf5\uc6d0\ub418\uc5c8\uc2b5\ub2c8\ub2e4',
      gameProfileActive: (n) => `\uac8c\uc784 \ud504\ub85c\ud544 \ud65c\uc131: ${n}`,
      switchedPersona: (m) => `${m} \ubaa8\ub4dc\ub85c \uc804\ud658\ub428`,
      hardwareSteamDeckDock: '\ud558\ub4dc\uc6e8\uc5b4 \ud504\ub85c\ud544: Steam Deck Dock (Audio Off)',
      hardwarePcWindows: '\ud558\ub4dc\uc6e8\uc5b4 \ud504\ub85c\ud544: PC Windows (Speaker DSP)',
      stateCharging: '(\ucda9\uc804 \uc911)',
      stateExternalPower: '(\uc804\uc6d0 \uc5f0\uacb0\ub428)'
    }
  },
  'zh-Hans': {
    tray: {
      gamePrefix: '\u6e38\u620f',
      personaPrefix: '\u6a21\u5f0f',
      quietMode: '\u9759\u97f3\u6a21\u5f0f (Audio Off)',
      desktopMode: '桌面模式 (静音 + 低亮度灯条)',
      gameMode: '游戏模式 (均衡)',
      hardwareProfile: '\u786c\u4ef6\u914d\u7f6e',
      pcWindows: 'PC Windows',
      steamDeckDock: 'Steam Deck Dock',
      openApp: (appName) => `\u6253\u5f00 ${appName}`,
      quit: '\u9000\u51fa'
    },
    tooltip: {
      charging: '\u6b63\u5728\u5145\u7535',
      externalPower: '\u5df2\u8fde\u63a5\u7535\u6e90',
      chargingSuffix: '(\u5145\u7535\u4e2d)',
      externalPowerSuffix: '(\u5df2\u63a5\u7535\u6e90)'
    },
    toast: {
      connected: '\u624b\u67c4\u5df2\u8fde\u63a5',
      connectedBattery: (b) => `\u624b\u67c4\u5df2\u8fde\u63a5 \u2014 \u7535\u91cf ${b}`,
      disconnected: '\u624b\u67c4\u5df2\u65ad\u5f00\u8fde\u63a5',
      batteryLow: (b) => `\u624b\u67c4\u7535\u91cf\u4f4e\uff1a${b}`,
      charging: '\u624b\u67c4\u6b63\u5728\u5145\u7535',
      chargingBattery: (b) => `\u624b\u67c4\u6b63\u5728\u5145\u7535 \u2014 \u7535\u91cf ${b}`,
      fullyCharged: '\u624b\u67c4\u5df2\u5145\u6ee1\u7535',
      fullyChargedBattery: (b) => `\u624b\u67c4\u5df2\u5145\u6ee1\u7535 \u2014 \u7535\u91cf ${b}`,
      chargingStopped: '\u624b\u67c4\u5df2\u505c\u6b62\u5145\u7535',
      chargingStoppedBattery: (b) => `\u624b\u67c4\u5df2\u505c\u6b62\u5145\u7535 \u2014 \u7535\u91cf ${b}`,
      batteryUnavailable: '\u6682\u65e0\u6cd5\u83b7\u53d6\u624b\u67c4\u7535\u91cf',
      batteryLevel: (b) => `\u624b\u67c4\u7535\u91cf\uff1a${b}`,
      micMuted: '\u624b\u67c4\u9ea6\u514b\u98ce\u5df2\u9759\u97f3',
      micUnmuted: '\u624b\u67c4\u9ea6\u514b\u98ce\u5df2\u53d6\u6d88\u9759\u97f3',
      notificationsWorking: '\u901a\u77e5\u529f\u80fd\u6b63\u5e38\u3002',
      restoredDefaultProfile: '\u5df2\u6062\u590d\u9ed8\u8ba4\u624b\u67c4\u914d\u7f6e',
      gameProfileActive: (n) => `\u5df2\u542f\u7528\u6e38\u620f\u914d\u7f6e\uff1a${n}`,
      switchedPersona: (m) => `\u5df2\u5207\u6362\u4e3a ${m} \u6a21\u5f0f`,
      hardwareSteamDeckDock: '\u786c\u4ef6\u914d\u7f6e\uff1aSteam Deck Dock (Audio Off)',
      hardwarePcWindows: '\u786c\u4ef6\u914d\u7f6e\uff1aPC Windows (Speaker DSP)',
      stateCharging: '(\u5145\u7535\u4e2d)',
      stateExternalPower: '(\u5df2\u63a5\u7535\u6e90)'
    }
  }
};

export function resolveMainUiLocale(
  localePreference: string | undefined,
  systemLocale: string
): UiLocaleId {
  if (localePreference && localePreference !== 'system') {
    const matched = matchingUiLocale(localePreference);
    if (matched) return matched;
  }
  return matchingUiLocale(systemLocale) ?? 'en';
}

export function getTrayLocaleLabels(
  localePreference: string | undefined,
  systemLocale: string
): TrayLocaleLabels {
  return MESSAGES[resolveMainUiLocale(localePreference, systemLocale)].tray;
}

export function formatTrayTooltipBatteryLine(
  name: string,
  batteryPercent: number | null,
  powerState: TrayPowerLabelState,
  localePreference: string | undefined,
  systemLocale: string
): string {
  const tooltip = MESSAGES[resolveMainUiLocale(localePreference, systemLocale)].tooltip;
  if (batteryPercent === null) {
    if (powerState === 'charging') return `${name} \u2014 ${tooltip.charging}`;
    if (powerState === 'external-power') return `${name} \u2014 ${tooltip.externalPower}`;
    return name;
  }
  if (powerState === 'charging') return `${name} \u2014 ${batteryPercent}% ${tooltip.chargingSuffix}`;
  if (powerState === 'external-power') {
    return `${name} \u2014 ${batteryPercent}% ${tooltip.externalPowerSuffix}`;
  }
  return `${name} \u2014 ${batteryPercent}%`;
}

function localizeBatteryStateSuffix(raw: string, locale: MainLocaleMessages['toast']): string {
  return raw
    .replace('(charging)', locale.stateCharging)
    .replace('(connected to power)', locale.stateExternalPower);
}

export function localizeToastBody(
  body: string,
  localePreference: string | undefined,
  systemLocale: string
): string {
  const locale = resolveMainUiLocale(localePreference, systemLocale);
  if (locale === 'en') {
    return body;
  }
  const t = MESSAGES[locale].toast;

  if (body === 'Controller connected') return t.connected;
  if (body.startsWith('Controller connected \u2014 battery ')) {
    return t.connectedBattery(
      localizeBatteryStateSuffix(body.slice('Controller connected \u2014 battery '.length), t)
    );
  }
  if (body === 'Controller disconnected') return t.disconnected;
  if (body.startsWith('Controller battery low: ')) {
    return t.batteryLow(body.slice('Controller battery low: '.length));
  }
  if (body === 'Controller charging') return t.charging;
  if (body.startsWith('Controller charging \u2014 battery ')) {
    return t.chargingBattery(
      localizeBatteryStateSuffix(body.slice('Controller charging \u2014 battery '.length), t)
    );
  }
  if (body === 'Controller fully charged') return t.fullyCharged;
  if (body.startsWith('Controller fully charged \u2014 battery ')) {
    return t.fullyChargedBattery(
      localizeBatteryStateSuffix(body.slice('Controller fully charged \u2014 battery '.length), t)
    );
  }
  if (body === 'Controller charging stopped') return t.chargingStopped;
  if (body.startsWith('Controller charging stopped \u2014 battery ')) {
    return t.chargingStoppedBattery(
      localizeBatteryStateSuffix(body.slice('Controller charging stopped \u2014 battery '.length), t)
    );
  }
  if (body === 'Controller battery level is not available yet') return t.batteryUnavailable;
  if (body.startsWith('Controller battery: ')) {
    return t.batteryLevel(
      localizeBatteryStateSuffix(body.slice('Controller battery: '.length), t)
    );
  }
  if (body === 'Controller mic muted') return t.micMuted;
  if (body === 'Controller mic unmuted') return t.micUnmuted;
  if (body === 'Notifications are working.') return t.notificationsWorking;
  if (body === 'Restored default controller profile') return t.restoredDefaultProfile;
  if (body.startsWith('Game profile active: ')) {
    return t.gameProfileActive(body.slice('Game profile active: '.length));
  }
  if (body.startsWith('Switched to ') && body.endsWith(' mode')) {
    return t.switchedPersona(body.slice('Switched to '.length, -' mode'.length));
  }
  if (body === 'Hardware profile: Steam Deck Dock (Audio Off)') return t.hardwareSteamDeckDock;
  if (body === 'Hardware profile: PC Windows (Speaker DSP)') return t.hardwarePcWindows;
  return body;
}
