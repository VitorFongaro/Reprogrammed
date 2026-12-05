import Phaser from 'phaser';
import GameScene from './scenes/GameScene';
import OptionsScene from './scenes/OptionsScene';
import PauseMenuScene from './scenes/PauseMenuScene';
import IntroScene from './scenes/IntroScene';
import SpritTestScene from './scenes/SpritTestScene';
import PoraoScene from './scenes/chapter1/PoraoScene';
import SalaArquivosScene from './scenes/chapter1/SalaArquivosScene';
import SalaControleScene from './scenes/chapter1/SalaControleScene';
import TreinamentoScene from './scenes/chapter1/TreinamentoScene';
import SentinelaScene from './scenes/chapter1/SentinelaScene';
import SalaSegurancaScene from './scenes/chapter1/SalaSegurancaScene';
import BattleScene from './scenes/chapter1/BattleScene';
import ReprogramScene from './scenes/chapter1/ReprogramScene';
import CorredorScene from './scenes/chapter1/CorredorScene';
import SaguaoScene from './scenes/chapter1/SaguaoScene';
import RecepcaoScene from './scenes/chapter2/RecepcaoScene';
import JardimScene from './scenes/chapter2/JardimScene';
import ExpedicaoScene from './scenes/chapter2/ExpedicaoScene';
import HallScene from './scenes/chapter2/HallScene';
import CorredorTerreoScene from './scenes/chapter2/CorredorTerreoScene';
import ElevadorScene from './scenes/chapter2/ElevadorScene';
import ObservatorioScene from './scenes/chapter3/ObservatorioScene';
import LaboratorioScene from './scenes/chapter2/LaboratorioScene';
import SalaLeoScene from './scenes/chapter2/SalaLeoScene';
import DepositoScene from './scenes/chapter2/DepositoScene';
import SalaWitchScene from './scenes/chapter2/SalaWitchScene';
import LinhaMontagemScene from './scenes/chapter3/LinhaMontagemScene';
import SalaAdaScene from './scenes/chapter3/SalaAdaScene';
import RefrigeracaoScene from './scenes/chapter3/RefrigeracaoScene';
import DataCenterScene from './scenes/chapter3/DataCenterScene';
import PonteLuzScene from './scenes/chapter3/PonteLuzScene';
import AntessalaScene from './scenes/chapter3/AntessalaScene';
import NucleoScene from './scenes/chapter3/NucleoScene';
import InventoryScene from './scenes/InventoryScene';
import { loadInventory } from './state/inventory.js';

// Carrega o inventário (localStorage) antes de qualquer cena abri-lo.
loadInventory();

const config = {
    type: Phaser.AUTO,
    parent: 'game-container',

    width: 1280,
    height: 720,

    pixelArt: true,
    // O menu deixa o canvas transparente por cima do vídeo (ui/MenuVideo).
    transparent: true,

    physics: {
        default: 'arcade',
        arcade: {
            debug: false
        }
    },

    scene: [
        GameScene,
        OptionsScene,
        IntroScene,
        SpritTestScene,
        PoraoScene,
        SalaArquivosScene,
        SalaControleScene,
        TreinamentoScene,
        SentinelaScene,
        SalaSegurancaScene,
        BattleScene,
        ReprogramScene,
        CorredorScene,
        SaguaoScene,
        // Capítulo 2: a recepção é a primeira sala do mapa definitivo (térreo);
        // as outras ainda são salas de teste provisórias.
        RecepcaoScene,
        JardimScene,
        ExpedicaoScene,
        HallScene,
        CorredorTerreoScene,
        ElevadorScene,
        LaboratorioScene,
        SalaLeoScene,
        DepositoScene,
        SalaWitchScene,
        LinhaMontagemScene,
        RefrigeracaoScene,
        DataCenterScene,
        PonteLuzScene,
        AntessalaScene,
        NucleoScene,
        ObservatorioScene,
        SalaAdaScene,
        // Overlays por último: renderizam por cima das salas (ver bringToTop).
        PauseMenuScene,
        InventoryScene
    ]
};

const game = new Phaser.Game(config);

// Atalho de desenvolvimento (não entra no build): permite pular cenas pelo
// console do navegador, ex.: __game.scene.start("cap1-porao").
if (import.meta.env.DEV) {
    window.__game = game;
}
