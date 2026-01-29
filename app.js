/* ========================================
   贪吃蛇游戏 - 应用逻辑
   ======================================== */

// ==========================================
// 用户系统模块
// ==========================================
const UserSystem = {
    // 当前用户
    currentUser: null,
    isGuest: false,

    // 初始化
    init() {
        // 检查是否已登录
        const savedUser = localStorage.getItem('snakeGame_currentUser');
        if (savedUser) {
            this.currentUser = JSON.parse(savedUser);
            this.updateLoginTime();
            this.showGamePage();
        }
    },

    // 获取所有用户
    getUsers() {
        const users = localStorage.getItem('snakeGame_users');
        return users ? JSON.parse(users) : {};
    },

    // 保存用户数据
    saveUsers(users) {
        localStorage.setItem('snakeGame_users', JSON.stringify(users));
    },

    // 注册新用户
    register(username, password) {
        if (!username || !password) {
            return { success: false, message: '请输入用户名和密码' };
        }
        if (username.length < 2) {
            return { success: false, message: '用户名至少2个字符' };
        }
        if (password.length < 4) {
            return { success: false, message: '密码至少4个字符' };
        }

        const users = this.getUsers();
        if (users[username]) {
            return { success: false, message: '用户名已存在' };
        }

        // 创建新用户
        users[username] = {
            password: password, // 实际项目中应该加密
            highScore: 0,
            gamesPlayed: 0,
            totalScore: 0,
            createdAt: new Date().toISOString(),
            lastLogin: new Date().toISOString()
        };
        this.saveUsers(users);

        return { success: true, message: '注册成功' };
    },

    // 登录
    login(username, password) {
        if (!username || !password) {
            return { success: false, message: '请输入用户名和密码' };
        }

        const users = this.getUsers();
        if (!users[username]) {
            return { success: false, message: '用户不存在' };
        }
        if (users[username].password !== password) {
            return { success: false, message: '密码错误' };
        }

        // 更新登录时间
        users[username].lastLogin = new Date().toISOString();
        this.saveUsers(users);

        this.currentUser = {
            username: username,
            ...users[username]
        };
        this.isGuest = false;
        localStorage.setItem('snakeGame_currentUser', JSON.stringify(this.currentUser));

        return { success: true, message: '登录成功' };
    },

    // 游客登录
    loginAsGuest() {
        this.currentUser = {
            username: '游客',
            highScore: 0,
            gamesPlayed: 0,
            totalScore: 0,
            lastLogin: new Date().toISOString()
        };
        this.isGuest = true;
        // 游客数据不持久化
        return { success: true, message: '欢迎，游客！' };
    },

    // 登出
    logout() {
        this.currentUser = null;
        this.isGuest = false;
        localStorage.removeItem('snakeGame_currentUser');
        this.showAuthPage();
    },

    // 更新登录时间显示
    updateLoginTime() {
        if (this.currentUser && this.currentUser.lastLogin) {
            const loginTime = new Date(this.currentUser.lastLogin);
            document.getElementById('login-time').textContent =
                loginTime.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
        }
    },

    // 更新用户统计数据
    updateStats(score) {
        if (!this.currentUser) return;

        this.currentUser.gamesPlayed++;
        this.currentUser.totalScore += score;

        if (score > this.currentUser.highScore) {
            this.currentUser.highScore = score;
        }

        // 如果不是游客，保存到 localStorage
        if (!this.isGuest) {
            const users = this.getUsers();
            users[this.currentUser.username] = {
                ...users[this.currentUser.username],
                highScore: this.currentUser.highScore,
                gamesPlayed: this.currentUser.gamesPlayed,
                totalScore: this.currentUser.totalScore
            };
            this.saveUsers(users);
            localStorage.setItem('snakeGame_currentUser', JSON.stringify(this.currentUser));
        }

        // 更新页面显示
        this.updateStatsDisplay();
    },

    // 更新统计显示
    updateStatsDisplay() {
        if (!this.currentUser) return;

        document.getElementById('high-score').textContent = this.currentUser.highScore;
        document.getElementById('games-played').textContent = this.currentUser.gamesPlayed;
        document.getElementById('total-score').textContent = this.currentUser.totalScore;
    },

    // 显示登录页面
    showAuthPage() {
        document.getElementById('auth-container').classList.remove('hidden');
        document.getElementById('game-container').classList.add('hidden');
    },

    // 显示游戏页面
    showGamePage() {
        document.getElementById('auth-container').classList.add('hidden');
        document.getElementById('game-container').classList.remove('hidden');

        // 更新用户信息显示
        document.getElementById('current-user').textContent = this.currentUser.username;
        this.updateStatsDisplay();
        this.updateLoginTime();
    }
};

// ==========================================
// 游戏核心模块
// ==========================================
const SnakeGame = {
    // 游戏配置
    config: {
        gridSize: 20,      // 网格大小
        speed: 150,        // 移动速度(ms)
        canvasSize: 400    // 画布大小
    },

    // 游戏状态
    state: {
        snake: [],         // 蛇身体坐标数组
        food: null,        // 食物坐标
        direction: 'right',// 当前方向
        nextDirection: 'right', // 下一步方向
        score: 0,          // 当前分数
        isRunning: false,  // 游戏是否运行中
        isPaused: false,   // 是否暂停
        gameLoop: null     // 游戏循环定时器
    },

    // Canvas 上下文
    canvas: null,
    ctx: null,

    // 初始化
    init() {
        this.canvas = document.getElementById('game-canvas');
        this.ctx = this.canvas.getContext('2d');

        // 调整 Canvas 大小
        this.adjustCanvasSize();

        // 绑定键盘事件
        this.bindEvents();

        // 绘制初始画面
        this.drawInitialScreen();
    },

    // 调整画布大小
    adjustCanvasSize() {
        const wrapper = document.querySelector('.canvas-wrapper');
        let maxSize = this.config.canvasSize; // 默认使用配置的大小

        // 只有当wrapper可见且有宽度时才重新计算
        if (wrapper && wrapper.clientWidth > 0) {
            maxSize = Math.min(wrapper.clientWidth - 20, this.config.canvasSize);
        }

        // 确保最小值
        maxSize = Math.max(maxSize, 200);

        this.canvas.width = maxSize;
        this.canvas.height = maxSize;

        // 重新计算网格大小
        this.config.cellSize = maxSize / this.config.gridSize;
    },

    // 绑定事件
    bindEvents() {
        // 键盘控制
        document.addEventListener('keydown', (e) => {
            if (!this.state.isRunning || this.state.isPaused) return;

            const key = e.key;
            const currentDir = this.state.direction;

            switch (key) {
                case 'ArrowUp':
                case 'w':
                case 'W':
                    if (currentDir !== 'down') this.state.nextDirection = 'up';
                    e.preventDefault();
                    break;
                case 'ArrowDown':
                case 's':
                case 'S':
                    if (currentDir !== 'up') this.state.nextDirection = 'down';
                    e.preventDefault();
                    break;
                case 'ArrowLeft':
                case 'a':
                case 'A':
                    if (currentDir !== 'right') this.state.nextDirection = 'left';
                    e.preventDefault();
                    break;
                case 'ArrowRight':
                case 'd':
                case 'D':
                    if (currentDir !== 'left') this.state.nextDirection = 'right';
                    e.preventDefault();
                    break;
            }
        });

        // 移动端控制按钮
        document.getElementById('up-btn')?.addEventListener('click', () => {
            if (this.state.direction !== 'down') this.state.nextDirection = 'up';
        });
        document.getElementById('down-btn')?.addEventListener('click', () => {
            if (this.state.direction !== 'up') this.state.nextDirection = 'down';
        });
        document.getElementById('left-btn')?.addEventListener('click', () => {
            if (this.state.direction !== 'right') this.state.nextDirection = 'left';
        });
        document.getElementById('right-btn')?.addEventListener('click', () => {
            if (this.state.direction !== 'left') this.state.nextDirection = 'right';
        });
    },

    // 开始游戏
    start() {
        // 重置状态
        this.reset();
        this.state.isRunning = true;
        this.state.isPaused = false;

        // 更新按钮状态
        document.getElementById('start-btn').textContent = '重新开始';
        document.getElementById('pause-btn').disabled = false;
        document.getElementById('pause-btn').textContent = '暂停';

        // 启动游戏循环
        this.state.gameLoop = setInterval(() => this.update(), this.config.speed);
    },

    // 重置游戏
    reset() {
        // 清除上一局的定时器
        if (this.state.gameLoop) {
            clearInterval(this.state.gameLoop);
        }

        // 初始化蛇的位置（从中间开始）
        const startX = Math.floor(this.config.gridSize / 2);
        const startY = Math.floor(this.config.gridSize / 2);
        this.state.snake = [
            { x: startX, y: startY },
            { x: startX - 1, y: startY },
            { x: startX - 2, y: startY }
        ];

        // 初始化方向
        this.state.direction = 'right';
        this.state.nextDirection = 'right';

        // 初始化分数
        this.state.score = 0;
        document.getElementById('current-score').textContent = '0';

        // 生成食物
        this.generateFood();
    },

    // 暂停/继续游戏
    togglePause() {
        if (!this.state.isRunning) return;

        this.state.isPaused = !this.state.isPaused;
        const pauseBtn = document.getElementById('pause-btn');

        if (this.state.isPaused) {
            clearInterval(this.state.gameLoop);
            pauseBtn.textContent = '继续';
            this.drawPauseScreen();
        } else {
            this.state.gameLoop = setInterval(() => this.update(), this.config.speed);
            pauseBtn.textContent = '暂停';
        }
    },

    // 游戏更新
    update() {
        // 更新方向
        this.state.direction = this.state.nextDirection;

        // 计算新头部位置
        const head = { ...this.state.snake[0] };
        switch (this.state.direction) {
            case 'up': head.y--; break;
            case 'down': head.y++; break;
            case 'left': head.x--; break;
            case 'right': head.x++; break;
        }

        // 检测碰撞
        if (this.checkCollision(head)) {
            this.gameOver();
            return;
        }

        // 添加新头部
        this.state.snake.unshift(head);

        // 检测是否吃到食物
        if (head.x === this.state.food.x && head.y === this.state.food.y) {
            this.state.score += 10;
            document.getElementById('current-score').textContent = this.state.score;
            this.generateFood();
        } else {
            // 没吃到食物，移除尾部
            this.state.snake.pop();
        }

        // 绘制游戏画面
        this.draw();
    },

    // 碰撞检测
    checkCollision(head) {
        // 墙壁碰撞
        if (head.x < 0 || head.x >= this.config.gridSize ||
            head.y < 0 || head.y >= this.config.gridSize) {
            return true;
        }

        // 自身碰撞
        for (let i = 0; i < this.state.snake.length; i++) {
            if (this.state.snake[i].x === head.x && this.state.snake[i].y === head.y) {
                return true;
            }
        }

        return false;
    },

    // 生成食物
    generateFood() {
        let newFood;
        do {
            newFood = {
                x: Math.floor(Math.random() * this.config.gridSize),
                y: Math.floor(Math.random() * this.config.gridSize)
            };
        } while (this.isOnSnake(newFood));

        this.state.food = newFood;
    },

    // 检查位置是否在蛇身上
    isOnSnake(pos) {
        return this.state.snake.some(segment =>
            segment.x === pos.x && segment.y === pos.y
        );
    },

    // 绘制游戏画面
    draw() {
        const cellSize = this.config.cellSize;

        // 清空画布
        this.ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // 绘制网格（可选，增加视觉效果）
        this.drawGrid();

        // 绘制食物
        this.drawFood();

        // 绘制蛇
        this.drawSnake();
    },

    // 绘制网格
    drawGrid() {
        const cellSize = this.config.cellSize;
        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
        this.ctx.lineWidth = 1;

        for (let i = 0; i <= this.config.gridSize; i++) {
            // 垂直线
            this.ctx.beginPath();
            this.ctx.moveTo(i * cellSize, 0);
            this.ctx.lineTo(i * cellSize, this.canvas.height);
            this.ctx.stroke();

            // 水平线
            this.ctx.beginPath();
            this.ctx.moveTo(0, i * cellSize);
            this.ctx.lineTo(this.canvas.width, i * cellSize);
            this.ctx.stroke();
        }
    },

    // 绘制食物
    drawFood() {
        const cellSize = this.config.cellSize;
        const food = this.state.food;
        const x = food.x * cellSize + cellSize / 2;
        const y = food.y * cellSize + cellSize / 2;
        const radius = cellSize / 2 - 2;

        // 发光效果
        this.ctx.shadowBlur = 15;
        this.ctx.shadowColor = '#ef4444';

        // 绘制食物（圆形）
        const gradient = this.ctx.createRadialGradient(x, y, 0, x, y, radius);
        gradient.addColorStop(0, '#fca5a5');
        gradient.addColorStop(1, '#ef4444');

        this.ctx.fillStyle = gradient;
        this.ctx.beginPath();
        this.ctx.arc(x, y, radius, 0, Math.PI * 2);
        this.ctx.fill();

        // 重置阴影
        this.ctx.shadowBlur = 0;
    },

    // 绘制蛇
    drawSnake() {
        const cellSize = this.config.cellSize;
        const snakeLength = this.state.snake.length;

        this.state.snake.forEach((segment, index) => {
            const x = segment.x * cellSize;
            const y = segment.y * cellSize;
            const size = cellSize - 2;

            // 计算渐变进度 (0 = 头部, 1 = 尾部)
            const progress = index / Math.max(snakeLength - 1, 1);

            // 透明度从头到尾递减 (1.0 -> 0.3)
            const alpha = 1.0 - progress * 0.7;

            // 头部特殊处理
            if (index === 0) {
                // 头部发光效果更强
                this.ctx.shadowBlur = 15;
                this.ctx.shadowColor = '#06b6d4';

                const gradient = this.ctx.createLinearGradient(x, y, x + size, y + size);
                gradient.addColorStop(0, '#22d3ee');
                gradient.addColorStop(1, '#06b6d4');
                this.ctx.fillStyle = gradient;
            } else {
                // 身体部分：从 Cyan 渐变到 Fuchsia，同时透明度递减
                this.ctx.shadowBlur = 8 * (1 - progress * 0.5);
                this.ctx.shadowColor = `rgba(217, 70, 239, ${alpha})`;

                // 颜色从 Cyan 渐变到 Fuchsia
                const r = Math.round(6 + (217 - 6) * progress);    // 6 -> 217
                const g = Math.round(182 + (70 - 182) * progress); // 182 -> 70
                const b = Math.round(212 + (239 - 212) * progress); // 212 -> 239

                const gradient = this.ctx.createLinearGradient(x, y, x + size, y + size);
                gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha})`);
                gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, ${alpha * 0.8})`);
                this.ctx.fillStyle = gradient;
            }

            // 绘制圆角矩形
            this.ctx.beginPath();
            this.roundRect(x + 1, y + 1, size, size, 4);
            this.ctx.fill();
        });

        // 重置阴影
        this.ctx.shadowBlur = 0;
    },

    // 绘制圆角矩形辅助函数
    roundRect(x, y, width, height, radius) {
        this.ctx.moveTo(x + radius, y);
        this.ctx.lineTo(x + width - radius, y);
        this.ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
        this.ctx.lineTo(x + width, y + height - radius);
        this.ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
        this.ctx.lineTo(x + radius, y + height);
        this.ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
        this.ctx.lineTo(x, y + radius);
        this.ctx.quadraticCurveTo(x, y, x + radius, y);
    },

    // 绘制初始画面
    drawInitialScreen() {
        this.ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        this.drawGrid();

        // 绘制提示文字
        this.ctx.fillStyle = '#64748b';
        this.ctx.font = '16px Outfit';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('点击"开始游戏"按钮开始', this.canvas.width / 2, this.canvas.height / 2 - 10);
        this.ctx.fillText('使用方向键或 WASD 控制', this.canvas.width / 2, this.canvas.height / 2 + 15);
    },

    // 绘制暂停画面
    drawPauseScreen() {
        // 半透明遮罩
        this.ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // 暂停文字
        this.ctx.fillStyle = '#f1f5f9';
        this.ctx.font = 'bold 24px Outfit';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('游戏暂停', this.canvas.width / 2, this.canvas.height / 2);
    },

    // 游戏结束
    gameOver() {
        clearInterval(this.state.gameLoop);
        this.state.isRunning = false;

        // 添加震动效果
        const canvasWrapper = document.querySelector('.canvas-wrapper');
        canvasWrapper.classList.add('shake');

        // 震动结束后移除 class
        setTimeout(() => {
            canvasWrapper.classList.remove('shake');
        }, 500);

        // 更新用户统计
        const isNewRecord = this.state.score > UserSystem.currentUser.highScore;
        UserSystem.updateStats(this.state.score);

        // 延迟显示游戏结束弹窗，让震动效果先完成
        setTimeout(() => {
            document.getElementById('final-score').textContent = this.state.score;
            document.getElementById('new-record').classList.toggle('hidden', !isNewRecord);
            document.getElementById('game-over-modal').classList.remove('hidden');
        }, 300);

        // 重置按钮状态
        document.getElementById('pause-btn').disabled = true;
    }
};

// ==========================================
// 页面初始化和事件绑定
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    // 初始化用户系统
    UserSystem.init();

    // 初始化游戏
    SnakeGame.init();

    // ===== 登录相关事件 =====

    // 登录按钮
    document.getElementById('login-btn').addEventListener('click', () => {
        const username = document.getElementById('login-username').value.trim();
        const password = document.getElementById('login-password').value;

        const result = UserSystem.login(username, password);
        if (result.success) {
            UserSystem.showGamePage();
            // 先调整画布大小，再绘制初始画面
            SnakeGame.adjustCanvasSize();
            SnakeGame.drawInitialScreen();
        } else {
            document.getElementById('auth-error').textContent = result.message;
        }
    });

    // 游客模式按钮
    document.getElementById('guest-btn').addEventListener('click', () => {
        UserSystem.loginAsGuest();
        UserSystem.showGamePage();
        // 先调整画布大小，再绘制初始画面
        SnakeGame.adjustCanvasSize();
        SnakeGame.drawInitialScreen();
    });

    // 注册按钮
    document.getElementById('register-btn').addEventListener('click', () => {
        const username = document.getElementById('register-username').value.trim();
        const password = document.getElementById('register-password').value;
        const confirm = document.getElementById('register-confirm').value;

        if (password !== confirm) {
            document.getElementById('auth-error').textContent = '两次密码输入不一致';
            return;
        }

        const result = UserSystem.register(username, password);
        if (result.success) {
            // 注册成功后自动登录
            UserSystem.login(username, password);
            UserSystem.showGamePage();
            // 先调整画布大小，再绘制初始画面
            SnakeGame.adjustCanvasSize();
            SnakeGame.drawInitialScreen();
        } else {
            document.getElementById('auth-error').textContent = result.message;
        }
    });

    // 显示注册表单
    document.getElementById('show-register').addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('login-form').classList.add('hidden');
        document.getElementById('register-form').classList.remove('hidden');
        document.getElementById('auth-error').textContent = '';
    });

    // 显示登录表单
    document.getElementById('show-login').addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('register-form').classList.add('hidden');
        document.getElementById('login-form').classList.remove('hidden');
        document.getElementById('auth-error').textContent = '';
    });

    // 登出按钮
    document.getElementById('logout-btn').addEventListener('click', () => {
        SnakeGame.reset();
        UserSystem.logout();
    });

    // ===== 游戏控制事件 =====

    // 开始游戏
    document.getElementById('start-btn').addEventListener('click', () => {
        SnakeGame.start();
    });

    // 暂停游戏
    document.getElementById('pause-btn').addEventListener('click', () => {
        SnakeGame.togglePause();
    });

    // 重新开始（弹窗中）
    document.getElementById('restart-btn').addEventListener('click', () => {
        document.getElementById('game-over-modal').classList.add('hidden');
        SnakeGame.start();
    });

    // 暂时退出（弹窗中）- 返回登录界面
    document.getElementById('exit-btn').addEventListener('click', () => {
        document.getElementById('game-over-modal').classList.add('hidden');
        SnakeGame.reset();
        UserSystem.logout();
    });

    // 回车键提交表单
    document.querySelectorAll('#login-form input').forEach(input => {
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                document.getElementById('login-btn').click();
            }
        });
    });

    document.querySelectorAll('#register-form input').forEach(input => {
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                document.getElementById('register-btn').click();
            }
        });
    });

    // 窗口大小变化时调整画布
    window.addEventListener('resize', () => {
        SnakeGame.adjustCanvasSize();
        if (!SnakeGame.state.isRunning) {
            SnakeGame.drawInitialScreen();
        } else {
            SnakeGame.draw();
        }
    });
});
