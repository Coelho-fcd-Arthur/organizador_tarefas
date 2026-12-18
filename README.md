# ProjectManager

O ProjectManager é um planejador de projetos gamificado que criei para resolver uma necessidade pessoal: organizar melhor o que preciso fazer e tornar o planejamento menos pesado. A ideia é dividir cada objetivo em uma estrutura simples — **Projetos > Semanas de 7 dias > Tarefas** — e usar elementos de jogos para ajudar a combater a procrastinação e manter a motivação.

Este é meu primeiro projeto prático de portfólio como estudante de Análise e Desenvolvimento de Sistemas. Ele também é uma oportunidade de aprender construindo algo que eu gostaria de usar no dia a dia.

## Acessar o site

O site será publicado pelo GitHub Pages após ativar o deploy em **Settings > Pages > Build and deployment > Source > GitHub Actions**. Depois que o primeiro deploy terminar, ele ficará disponível em:

<https://coelho-fcd-arthur.github.io/organizador_tarefas/>

## Transparência sobre o desenvolvimento com IA

Desenvolvi este projeto com o auxílio de Inteligência Artificial, que usei como ferramenta de aprendizado, apoio para explorar soluções e aceleração da escrita de código. A IA fez parte do processo, mas estudar, testar e entender o funcionamento das soluções também foi parte importante do meu trabalho.

Durante o desenvolvimento, pratiquei lógica de programação ao organizar regras como a conclusão de tarefas, o cálculo de recompensas e a progressão de níveis. Também aprendi mais sobre manipulação do DOM para atualizar a interface, estilização com CSS e organização de dados em objetos e listas — incluindo a persistência das informações no navegador. Este README procura explicar essas escolhas com clareza, sem apresentar o projeto como se a IA não tivesse participado.

## Funcionalidades principais

- **Organização hierárquica:** projetos com semanas de nome editável; cada semana contém sete dias fixos, de segunda a domingo, e cada dia pode ter várias tarefas.
- **Tarefas com prioridade:** prioridades baixa, média e alta, além de etiquetas, notas, busca e filtros.
- **Gamificação:** tarefas concluídas rendem XP e moedas; o XP determina o nível do usuário.
- **Lojinha de recompensas:** cadastro de recompensas personalizadas, resgate com moedas e inventário.
- **Drag & Drop nativo:** mova tarefas entre os dias usando o recurso nativo do navegador.
- **Pomodoro:** temporizador com ciclos de foco e pausa; concluir um ciclo de foco concede moedas bônus.
- **Bloco de notas:** anotações rápidas vinculadas ao projeto.
- **Tema escuro e claro:** alternância entre os dois temas.
- **Backup em JSON:** exportação dos dados para arquivo e importação de um backup.

## Tecnologias utilizadas

- **HTML5** para a estrutura da aplicação.
- **CSS3** com variáveis CSS para os temas e uma identidade visual monocromática, inspirada no brutalismo: contraste alto, bordas marcadas, cantos retos e sombras duras.
- **JavaScript puro (Vanilla JS)** para a lógica, os eventos e a manipulação do DOM.
- **`localStorage`** para manter os dados salvos localmente no navegador.

## Estrutura do projeto

```text
.
├── index.html       # Estrutura da interface
├── css/
│   └── style.css    # Estilos, layout e temas
├── js/
│   └── app.js       # Estado, regras e interações
├── README.md
└── .gitignore
```

## Como algumas partes funcionam

### Estrutura da interface — `index.html`

O HTML referencia o arquivo de estilos e declara o tema inicial. O JavaScript é carregado no final do `body`, junto aos elementos da interface que ele controla.

```html
<!-- O atributo define o tema inicial e é atualizado pelo JavaScript. -->
<html lang="pt-BR" data-theme="dark">
...
<link rel="stylesheet" href="css/style.css" />
...
<button id="btn-theme" class="btn-icon" title="Alternar Tema Claro/Escuro">☀️</button>
...
<!-- Carrega a lógica depois da estrutura da página. -->
<script src="js/app.js"></script>
```

O atributo `data-theme` é usado pelo CSS para selecionar as cores do tema; o botão com `id="btn-theme"` é conectado aos eventos do JavaScript.

### Temas com variáveis CSS — `css/style.css`

As variáveis do `:root` definem as cores do modo claro. O seletor `[data-theme="dark"]` substitui esses valores no modo escuro:

```css
:root {
  /* Valores do tema claro. */
  --bg: #f0f0f0;
  --surface: #ffffff;
  --text: #000000;
  --accent: #000000;
  --shadow-hard: 4px 4px 0 #000000;
}

[data-theme="dark"] {
  /* O seletor sobrescreve as variáveis quando o tema é escuro. */
  --bg: #000000;
  --surface: #0e0e0e;
  --text: #ffffff;
  --accent: #ffffff;
  --shadow-hard: 4px 4px 0 #ffffff;
}
```

Como os componentes usam propriedades como `var(--bg)` e `var(--text)`, a troca do atributo no elemento `<html>` atualiza a aparência sem precisar manter duas versões de cada componente.

### Salvamento no navegador — `js/app.js`

O estado da aplicação é convertido em JSON e gravado sob uma chave própria. Ao iniciar, o código tenta ler essa chave e reconstruir o estado:

```js
function loadState() {
  try {
    const raw = localStorage.getItem(CONFIG.STORAGE_KEY);
    return raw ? normalizeState(JSON.parse(raw)) : getDefaultState();
  } catch (error) {
    console.error("Erro ao carregar os dados salvos:", error);
    return getDefaultState();
  }
}

function saveState() {
  try {
    localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error("Não foi possível salvar os dados:", error);
    showToast("Não foi possível salvar os dados neste navegador.", "error");
  }
}
```

Na configuração, a chave é `organizaplay_data_v1`. Isso mantém os dados no navegador utilizado; limpar os dados do navegador pode removê-los, por isso também existe a opção de exportar um backup.

### XP, níveis e moedas — `js/app.js`

Cada prioridade associa uma tarefa a uma quantidade de XP e moedas. Ao marcar uma tarefa como concluída, o código aplica a recompensa correspondente:

```js
const CONFIG = {
  // Recompensas definidas na configuração do aplicativo.
  REWARDS_BY_PRIORITY: {
    baixa: { label: "Baixa", xp: 10, coins: 5 },
    media: { label: "Média", xp: 25, coins: 15 },
    alta:  { label: "Alta", xp: 50, coins: 30 }
  }
};

if (isCompleting) {
  // A conclusão soma os valores definidos para a prioridade da tarefa.
  state.xp += reward.xp;
  state.coins += reward.coins;
}
```

O nível começa em 1 e aumenta a cada 100 XP. Se a tarefa for desmarcada, o projeto estorna a recompensa correspondente.

### Alternância do tema — `js/app.js`

O clique no botão inverte o tema guardado no estado, salva a alteração e redesenha a interface:

```js
$("btn-theme").addEventListener("click", () => {
  // Alterna e salva a preferência antes de redesenhar a interface.
  state.theme = state.theme === "dark" ? "light" : "dark";
  saveState();
  renderAll();
});
```

Na renderização, o valor do estado é aplicado ao atributo que o CSS observa:

```js
document.documentElement.setAttribute("data-theme", state.theme);
```

## Como executar

Não é necessário instalar dependências ou configurar um servidor:

1. Clone o repositório:

   ```bash
   git clone https://github.com/Coelho-fcd-Arthur/organizador_tarefas.git
   ```

2. Abra a pasta clonada.
3. Abra o arquivo `index.html` diretamente no navegador.

## Publicar este projeto no GitHub

O repositório `organizador_tarefas` já foi criado no GitHub. Para enviar os arquivos locais, abra o terminal na pasta do projeto e execute:

```bash
git init
git add .
git commit -m "Adiciona projeto ProjectManager"
git branch -M main
git remote add origin https://github.com/Coelho-fcd-Arthur/organizador_tarefas.git
git push -u origin main
```

Se o Git disser que já existe um repositório local, pule `git init`. Se disser que o remoto `origin` já existe, use `git remote set-url origin https://github.com/Coelho-fcd-Arthur/organizador_tarefas.git` no lugar de `git remote add origin ...`. Depois, repita o `git push -u origin main`.



---

## Guia para localizar cada parte do código

O projeto está dividido por responsabilidade. Use este mapa para encontrar rapidamente
onde uma parte do site é definida ou como ela funciona.

### 1. `index.html` — estrutura da página
Use este arquivo quando quiser localizar ou alterar os elementos que aparecem no site.

| Grupo | O que representa |
|---|---|
| Cabeçalho superior | Logo, abas, nível, XP, moedas e controles do Pomodoro |
| Planejamento | Barra lateral de projetos e área principal |
| Filtros | Busca, prioridade e opção para ocultar tarefas concluídas |
| Bloco de notas | Área de anotações do projeto |
| Lojinha | Formulário, prateleira de recompensas e inventário |
| Modal de tarefa | Janela para cadastrar uma tarefa |
| Notificações | Espaço onde aparecem mensagens temporárias |

### 2. `css/style.css` — aparência do site
Use este arquivo quando quiser alterar cores, tamanhos, espaçamentos, posicionamento,
bordas, animações ou comportamento responsivo.

| Grupo | O que representa |
|---|---|
| Variáveis de tema | Cores, sombras, fontes e medidas gerais |
| Reset e base | Regras iniciais aplicadas aos elementos HTML |
| Botões e formulários | Aparência de botões, campos, seletores e cartões |
| Cabeçalho e layout | Organização do topo, menu lateral e conteúdo |
| Projetos e tarefas | Aparência das semanas, dias e cartões de tarefa |
| Bloco de notas e lojinha | Estilo dos painéis auxiliares |
| Modal e notificações | Janelas e mensagens temporárias |
| Responsividade | Ajustes para telas menores |
| Acessibilidade | Foco por teclado e preferência por movimento reduzido |

O próprio arquivo CSS possui um índice no início e títulos numerados ao longo do código.

### 3. `js/app.js` — funcionamento do site
Use este arquivo quando quiser entender ou alterar regras, cálculos, salvamento ou ações.

| Grupo | O que representa |
|---|---|
| 1. Configuração e estado | Regras gerais, variáveis e estrutura inicial dos dados |
| 2. Persistência e utilitários | Criar IDs, salvar/carregar dados e funções auxiliares |
| 3. XP, níveis e moedas | Cálculo de níveis e recompensas por tarefas |
| 4. Renderização | Atualização visual das telas e componentes |
| 5. Semanas, dias e tarefas | Exibição, edição, conclusão e movimentação de tarefas |
| 6. Modal de tarefa | Abrir e fechar o formulário de tarefa |
| 7. Lojinha e inventário | Exibir, resgatar e utilizar recompensas |
| 8. Pomodoro | Contagem regressiva, pausa e bônus |
| 9. Cadastro e gerenciamento | Criar/excluir projetos, semanas e tarefas |
| 10. Backup e restauração | Exportar e importar os dados em JSON |
| 11. Eventos da interface | Conectar botões, formulários, filtros e atalhos |
| 12. Inicialização | Executar a preparação do aplicativo ao carregar a página |

### Como as três partes trabalham juntas

- **HTML** cria os elementos que existem na página.
- **CSS** define como esses elementos aparecem.
- **JavaScript** encontra os elementos HTML, reage às ações do usuário,
  altera os dados e atualiza a tela.

Exemplo: o botão de concluir tarefa é criado no HTML/JavaScript, recebe sua aparência
no CSS e tem sua ação programada no JavaScript. Ao concluir a tarefa, o JavaScript
atualiza o estado, calcula XP/moedas, salva os dados e redesenha a área necessária.

**Observação:** esta reorganização acrescenta índices e comentários para facilitar a leitura.
A lógica das funcionalidades foi mantida, sem intenção de mudar o comportamento do aplicativo.


## Nova funcionalidade: passos dentro de cada tarefa

Agora cada tarefa pode ter uma lista própria de passos (etapas menores).
- **JavaScript:** procure por `MODAL DE PASSOS DA TAREFA` em `js/app.js`.
- **HTML:** procure por `MODAL DE PASSOS DA TAREFA` em `index.html`.
- **CSS:** procure por `Passos da tarefa` em `css/style.css`.

Clique em uma tarefa para abrir seus passos. É possível adicionar etapas, marcar cada uma como concluída e acompanhar quantas foram finalizadas.
