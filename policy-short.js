/* THE SHORT VERSION OF PRIVACY AND TERMS, IN THE READER'S LANGUAGE
   ============================================================================
   privacy.html and terms.html each open with "The short version". Those points
   are here in the eighteen languages that have no full copy of their own
   (Indonesian does: privacy-id.html and terms-id.html). The full text stays in
   English under it, and the card says that the English is the one that counts.

   CHANGE THE ENGLISH LIST AND CHANGE THIS IN THE SAME COMMIT. The order below is
   the order of the list on the page: seven points of privacy, eight of terms.
   tests/policy-short.test.mjs counts them.

   Each language: heading, note, p: privacy, t: terms.
   ========================================================================= */
(function () {
  'use strict';
  var S = {
zh: { h: '简短版', n: '下面的完整文本为英文，如有出入以英文为准。', p: [
  'NovaClip 上没有广告，也没有任何东西在不同网站之间跟踪你。',
  '有一个统计工具：Google Analytics，用来统计哪些页面被访问。它能看到什么写在下面，你可以关闭它。',
  '账号就是这个浏览器保存的一把密钥，在第一次有东西要保存时生成。你可以加上用户名和密码。注册账号不需要提供姓名或邮箱，密码也从不离开你的设备。',
  'NovaClip 不再有面部、声音或打字节奏登录。这些功能已被移除，它们存储的数据也已删除。',
  '除非你自己选择，摄像头和麦克风的内容都不会上传。只有两种情况会发送：AI 检查会发送片段中的四张静止画面，发布到 YouTube 会发送你的视频。',
  '你制作的几乎所有内容都存在你自己的浏览器里，而不是服务器上。如果你有账号，剪辑本身（剪切、文字、特效）会随账号保存。',
  '我们不向任何人出售任何东西，因为我们没有值得出售的数据。'], t: [
  '你必须年满 13 岁。未满 18 岁，付款前请先征得父母同意。',
  '你制作的内容属于你。我们不主张对你的视频、照片或文字的所有权。',
  '不要用 NovaClip 伤害、骚扰或冒充他人，也不要上传你无权使用的内容。',
  '照片库和素材库可以免费使用。请注明作者，有一个按钮会替你写好署名。',
  '如果这里有属于你且不该出现的内容，请发邮件给我们，主题写 copyright，我们会处理。',
  'AI 可能出错。它是起点，不是建议，也永远不能代替真人。',
  '几乎所有内容都在你的浏览器里。清除数据后就没有了，账号保存在我们服务器上的内容除外。',
  '订阅会自动续费，直到你取消。你可以随时取消，已付费的部分可用到周期结束。'] },
hi: { h: 'संक्षेप में', n: 'नीचे पूरा पाठ अंग्रेज़ी में है, और अंतर होने पर अंग्रेज़ी वाला ही मान्य है।', p: [
  'NovaClip पर कोई विज्ञापन नहीं है, और कोई चीज़ एक वेबसाइट से दूसरी तक आपका पीछा नहीं करती।',
  'गिनती का एक ही साधन है: Google Analytics, जो गिनता है कि कौन से पेज देखे गए। उसे क्या दिखता है यह नीचे लिखा है, और आप उसे बंद कर सकते हैं।',
  'अकाउंट एक कुंजी है जो यह ब्राउज़र रखता है। वह तब बनती है जब पहली बार कुछ सेव करना हो। चाहें तो यूज़रनेम और पासवर्ड जोड़ सकते हैं। अकाउंट के लिए नाम या ईमेल देना ज़रूरी नहीं है, और पासवर्ड आपके डिवाइस से बाहर नहीं जाता।',
  'NovaClip में अब चेहरे, आवाज़ या टाइपिंग की लय से साइन-इन नहीं है। ये सुविधाएँ हटा दी गई हैं और उनका डेटा मिटा दिया गया है।',
  'जब तक आप खुद न चुनें, कैमरा या माइक्रोफ़ोन की कोई चीज़ अपलोड नहीं होती। सिर्फ़ दो चीज़ें कुछ भेजती हैं: AI जाँच क्लिप की चार स्थिर तस्वीरें भेजती है, और YouTube पर पोस्ट करने से आपका वीडियो जाता है।',
  'आप जो बनाते हैं, लगभग सब आपके अपने ब्राउज़र में रहता है, सर्वर पर नहीं। अगर आपका अकाउंट है, तो एडिट खुद (कट, टेक्स्ट, इफ़ेक्ट) उसके साथ सेव होता है।',
  'हम किसी को कुछ नहीं बेचते, क्योंकि हमारे पास बेचने लायक कुछ है ही नहीं।'], t: [
  'आपकी उम्र 13 साल या उससे ज़्यादा होनी चाहिए। 18 से कम हैं तो पैसे देने से पहले माता-पिता से पूछें।',
  'आप जो बनाते हैं वह आपका है। आपके वीडियो, फ़ोटो या लेखन पर हम कोई मालिकाना हक़ नहीं जताते।',
  'NovaClip से किसी को चोट न पहुँचाएँ, परेशान न करें, किसी और का रूप न धरें, और वह चीज़ अपलोड न करें जिसका आपको अधिकार नहीं।',
  'फ़ोटो और फ़ुटेज लाइब्रेरी मुफ़्त हैं। जिसने बनाया उसे श्रेय दें, एक बटन वह पंक्ति आपके लिए लिख देता है।',
  'यहाँ कुछ आपका है जो नहीं होना चाहिए, तो विषय में copyright लिखकर हमें ईमेल करें, हम कार्रवाई करेंगे।',
  'AI ग़लत हो सकता है। वह शुरुआत है, सलाह नहीं, और कभी किसी इंसान की जगह नहीं ले सकता।',
  'लगभग सब कुछ आपके ब्राउज़र में रहता है। डेटा मिटाने पर वह चला जाता है, सिवाय उसके जो आपका अकाउंट हमारे सर्वर पर रखता है।',
  'सदस्यता तब तक अपने आप नवीनीकृत होती है जब तक आप रद्द न करें। कभी भी रद्द करें, और चुकाई गई अवधि के अंत तक इस्तेमाल करें।'] },
es: { h: 'La versión corta', n: 'El texto completo está abajo en inglés, y es el que vale si hay alguna diferencia.', p: [
  'En NovaClip no hay publicidad y nada te sigue de una web a otra.',
  'Hay una sola herramienta de medición, Google Analytics, que cuenta qué páginas se visitan. Lo que ve está explicado abajo y puedes desactivarla.',
  'Una cuenta es una clave que guarda este navegador, creada la primera vez que hay algo que guardar. Puedes añadir un usuario y una contraseña si quieres. No necesitas dar tu nombre ni tu correo para tener una cuenta, y la contraseña nunca sale de tu dispositivo.',
  'NovaClip ya no tiene inicio de sesión con la cara, la voz o el ritmo al teclear. Esas funciones se han eliminado y los datos que guardaban se han borrado.',
  'Nada de la cámara o el micrófono se sube si tú no lo eliges. Solo dos cosas envían algo: una revisión con IA envía cuatro imágenes fijas de un clip, y publicar en YouTube envía tu vídeo.',
  'Casi todo lo que haces se guarda en tu propio navegador, no en un servidor. Si tienes una cuenta, la edición en sí (cortes, textos, efectos) se guarda con ella.',
  'No vendemos nada a nadie, porque no tenemos nada que valga la pena vender.'], t: [
  'Tienes que tener 13 años o más. Si eres menor de 18, pregunta a tu madre, padre o tutor antes de pagar algo.',
  'Lo que haces es tuyo. No reclamamos la propiedad de tus vídeos, fotos o textos.',
  'No uses NovaClip para hacer daño, acosar o suplantar a nadie, y no subas cosas sobre las que no tienes derechos.',
  'Las bibliotecas de fotos y vídeos son de uso gratuito. Cita a quien lo hizo: hay un botón que escribe la línea por ti.',
  'Si aquí hay algo tuyo que no debería estar, escríbenos con copyright en el asunto y actuaremos.',
  'La IA puede equivocarse. Es un punto de partida, no un consejo, y nunca sustituye a una persona.',
  'Casi todo vive en tu navegador. Si borras tus datos, desaparece, salvo lo que tu cuenta guarda en nuestro servidor.',
  'Las suscripciones se renuevan hasta que las cancelas. Cancela cuando quieras y conserva lo que pagaste hasta que acabe el periodo.'] },
ar: { h: 'النسخة المختصرة', n: 'النص الكامل أدناه بالإنجليزية، وهو المعتمد إذا وُجد أي اختلاف.', p: [
  'لا توجد إعلانات على NovaClip، ولا شيء يتتبعك بين المواقع.',
  'هناك أداة قياس واحدة هي Google Analytics، وتحصي الصفحات التي تتم زيارتها. ما تراه موضّح أدناه، ويمكنك إيقافها.',
  'الحساب هو مفتاح يحتفظ به هذا المتصفح، ويُنشأ أول مرة يكون هناك شيء لحفظه. يمكنك إضافة اسم مستخدم وكلمة مرور إن أردت. لا تحتاج إلى إعطاء اسمك أو بريدك الإلكتروني لتملك حساباً، وكلمة المرور لا تغادر جهازك أبداً.',
  'لم يعد في NovaClip تسجيل دخول بالوجه أو الصوت أو إيقاع الكتابة. أُزيلت هذه الميزات وحُذفت البيانات التي خزّنتها.',
  'لا يُرفع أي شيء من الكاميرا أو الميكروفون إلا إذا اخترت ذلك. أمران فقط يرسلان شيئاً: فحص الذكاء الاصطناعي يرسل أربع صور ثابتة من المقطع، والنشر على YouTube يرسل الفيديو.',
  'كل ما تصنعه تقريباً محفوظ في متصفحك أنت، وليس على خادم. إذا كان لديك حساب، يُحفظ معه المونتاج نفسه (القصّات والنصوص والمؤثرات).',
  'لا نبيع أي شيء لأي أحد، لأننا لا نملك ما يستحق البيع.'], t: [
  'يجب أن يكون عمرك 13 سنة أو أكثر. إذا كنت دون 18، فاسأل أحد والديك قبل أن تدفع ثمن أي شيء.',
  'ما تصنعه هو ملكك. لا ندّعي ملكية فيديوهاتك أو صورك أو كتاباتك.',
  'لا تستخدم NovaClip لإيذاء أي شخص أو مضايقته أو انتحال شخصيته، ولا ترفع أشياء ليس لك حق فيها.',
  'مكتبتا الصور واللقطات مجانيتان. انسب العمل إلى صاحبه، وهناك زر يكتب السطر عنك.',
  'إذا كان هنا شيء يخصك ولا ينبغي أن يكون موجوداً، فراسلنا وضع كلمة copyright في عنوان الرسالة وسنتصرف.',
  'قد يخطئ الذكاء الاصطناعي. إنه نقطة بداية وليس نصيحة، ولا يحل أبداً محل إنسان.',
  'كل شيء تقريباً موجود في متصفحك. إذا مسحت بياناتك فقد ضاع، باستثناء ما يحفظه حسابك على خادمنا.',
  'تتجدد الاشتراكات حتى تلغيها. ألغِ في أي وقت، ويبقى لك ما دفعت ثمنه حتى نهاية الفترة.'] },
fr: { h: 'La version courte', n: "Le texte complet est ci-dessous en anglais, et c'est lui qui fait foi en cas de différence.", p: [
  "Il n'y a pas de publicité sur NovaClip, et rien ne vous suit d'un site à l'autre.",
  "Il y a un seul outil de mesure, Google Analytics, qui compte les pages visitées. Ce qu'il voit est expliqué plus bas, et vous pouvez le désactiver.",
  "Un compte est une clé gardée par ce navigateur, créée la première fois qu'il y a quelque chose à enregistrer. Vous pouvez ajouter un nom d'utilisateur et un mot de passe. Vous n'avez pas besoin de donner votre nom ni votre e-mail pour avoir un compte, et le mot de passe ne quitte jamais votre appareil.",
  "NovaClip n'a plus de connexion par le visage, la voix ou le rythme de frappe. Ces fonctions ont été retirées et leurs données supprimées.",
  "Rien de la caméra ou du micro n'est envoyé sans que vous le choisissiez. Deux choses seulement envoient quelque chose : une vérification par l'IA envoie quatre images fixes d'un clip, et publier sur YouTube envoie votre vidéo.",
  "Presque tout ce que vous créez est stocké dans votre propre navigateur, pas sur un serveur. Si vous avez un compte, le montage lui-même (coupes, textes, effets) est enregistré avec lui.",
  "Nous ne vendons rien à personne, parce que nous ne détenons rien qui vaille la peine d'être vendu."], t: [
  "Vous devez avoir 13 ans ou plus. Si vous avez moins de 18 ans, demandez à un parent avant de payer quoi que ce soit.",
  "Ce que vous créez est à vous. Nous ne revendiquons aucun droit de propriété sur vos vidéos, photos ou textes.",
  "N'utilisez pas NovaClip pour blesser, harceler ou usurper l'identité de quelqu'un, et n'envoyez rien sur quoi vous n'avez pas de droits.",
  "Les bibliothèques de photos et de vidéos sont gratuites. Citez l'auteur : un bouton écrit la ligne pour vous.",
  "Si quelque chose ici vous appartient et ne devrait pas y être, écrivez-nous avec copyright en objet et nous agirons.",
  "L'IA peut se tromper. C'est un point de départ, pas un conseil, et jamais un remplaçant pour une personne.",
  "Presque tout vit dans votre navigateur. Effacez vos données et tout disparaît, sauf ce que votre compte garde sur notre serveur.",
  "Les abonnements se renouvellent jusqu'à ce que vous les annuliez. Annulez quand vous voulez et gardez ce que vous avez payé jusqu'à la fin de la période."] },
bn: { h: 'সংক্ষেপে', n: 'সম্পূর্ণ লেখা নিচে ইংরেজিতে আছে, কোনো পার্থক্য থাকলে ইংরেজিটিই চূড়ান্ত।', p: [
  'NovaClip-এ কোনো বিজ্ঞাপন নেই, আর কিছুই এক ওয়েবসাইট থেকে আরেকটিতে তোমার পিছু নেয় না।',
  'পরিমাপের একটিই টুল আছে: Google Analytics, যা গোনে কোন পেজ দেখা হয়েছে। এটি কী দেখে তা নিচে লেখা আছে, আর তুমি এটি বন্ধ করতে পারো।',
  'অ্যাকাউন্ট হলো এই ব্রাউজারে রাখা একটি কী, যা প্রথমবার কিছু সেভ করার সময় তৈরি হয়। চাইলে ইউজারনেম ও পাসওয়ার্ড যোগ করতে পারো। অ্যাকাউন্টের জন্য নাম বা ইমেইল দিতে হয় না, আর পাসওয়ার্ড কখনো তোমার ডিভাইস ছেড়ে যায় না।',
  'NovaClip-এ আর মুখ, কণ্ঠ বা টাইপিংয়ের ছন্দ দিয়ে সাইন-ইন নেই। এই ফিচারগুলো সরানো হয়েছে এবং তাদের রাখা ডেটা মুছে ফেলা হয়েছে।',
  'তুমি নিজে না চাইলে ক্যামেরা বা মাইক্রোফোনের কিছুই আপলোড হয় না। শুধু দুটি জিনিস কিছু পাঠায়: AI পরীক্ষা ক্লিপের চারটি স্থির ছবি পাঠায়, আর YouTube-এ পোস্ট করলে তোমার ভিডিও যায়।',
  'তুমি যা বানাও তার প্রায় সবই তোমার নিজের ব্রাউজারে থাকে, সার্ভারে নয়। তোমার অ্যাকাউন্ট থাকলে এডিটটি নিজে (কাট, লেখা, ইফেক্ট) তার সঙ্গে সংরক্ষিত হয়।',
  'আমরা কারো কাছে কিছু বিক্রি করি না, কারণ বিক্রি করার মতো কিছু আমাদের কাছে নেই।'], t: [
  'তোমার বয়স ১৩ বা তার বেশি হতে হবে। ১৮-এর কম হলে কিছুর জন্য টাকা দেওয়ার আগে অভিভাবককে জিজ্ঞেস করো।',
  'তুমি যা বানাও তা তোমার। তোমার ভিডিও, ছবি বা লেখার মালিকানা আমরা দাবি করি না।',
  'কাউকে কষ্ট দিতে, হয়রানি করতে বা অন্যের পরিচয় নিতে NovaClip ব্যবহার কোরো না, আর যেটার অধিকার তোমার নেই তা আপলোড কোরো না।',
  'ছবি ও ফুটেজ লাইব্রেরি বিনামূল্যে ব্যবহার করা যায়। নির্মাতাকে কৃতিত্ব দাও, একটি বোতাম লাইনটি তোমার হয়ে লিখে দেয়।',
  'এখানে তোমার কিছু থাকলে যা থাকার কথা নয়, বিষয়ে copyright লিখে আমাদের ইমেইল করো, আমরা ব্যবস্থা নেব।',
  'AI ভুল করতে পারে। এটি শুরু করার জায়গা, পরামর্শ নয়, আর কখনো মানুষের বিকল্প নয়।',
  'প্রায় সবকিছু তোমার ব্রাউজারে থাকে। ডেটা মুছলে সব চলে যাবে, শুধু তোমার অ্যাকাউন্ট আমাদের সার্ভারে যা রাখে তা থাকবে।',
  'তুমি বাতিল না করা পর্যন্ত সাবস্ক্রিপশন নবায়ন হয়। যেকোনো সময় বাতিল করো, আর মেয়াদ শেষ পর্যন্ত যা কিনেছ তা থাকবে।'] },
pt: { h: 'A versão curta', n: 'O texto completo está abaixo em inglês, e é esse que conta se houver alguma diferença.', p: [
  'Não há publicidade na NovaClip e nada te segue de um site para outro.',
  'Há uma única ferramenta de medição, o Google Analytics, que conta que páginas são visitadas. O que ela vê está explicado abaixo e podes desligá-la.',
  'Uma conta é uma chave guardada por este navegador, criada na primeira vez que há algo para guardar. Podes acrescentar um nome de utilizador e uma palavra-passe. Não precisas de dar o teu nome nem o teu email para teres uma conta, e a palavra-passe nunca sai do teu dispositivo.',
  'A NovaClip já não tem início de sessão por rosto, voz ou ritmo de escrita. Essas funções foram removidas e os dados que guardavam foram apagados.',
  'Nada da câmara ou do microfone é enviado sem tu escolheres. Só duas coisas enviam algo: uma verificação com IA envia quatro imagens paradas de um clipe, e publicar no YouTube envia o teu vídeo.',
  'Quase tudo o que fazes fica guardado no teu próprio navegador, não num servidor. Se tiveres conta, a edição em si (cortes, textos, efeitos) é guardada com ela.',
  'Não vendemos nada a ninguém, porque não temos nada que valha a pena vender.'], t: [
  'Tens de ter 13 anos ou mais. Se tens menos de 18, pergunta a um dos teus pais antes de pagar alguma coisa.',
  'O que fazes é teu. Não reclamamos a propriedade dos teus vídeos, fotos ou textos.',
  'Não uses a NovaClip para magoar, assediar ou fazer-te passar por alguém, e não envies coisas sobre as quais não tens direitos.',
  'As bibliotecas de fotos e vídeos são gratuitas. Dá crédito a quem fez: há um botão que escreve a linha por ti.',
  'Se algo aqui é teu e não devia estar, envia-nos um email com copyright no assunto e nós tratamos disso.',
  'A IA pode errar. É um ponto de partida, não um conselho, e nunca substitui uma pessoa.',
  'Quase tudo vive no teu navegador. Se apagares os dados, desaparece, exceto o que a tua conta guarda no nosso servidor.',
  'As subscrições renovam até as cancelares. Cancela quando quiseres e ficas com o que pagaste até ao fim do período.'] },
ru: { h: 'Коротко', n: 'Полный текст ниже на английском, и при расхождениях действует именно он.', p: [
  'На NovaClip нет рекламы, и ничто не следит за вами на других сайтах.',
  'Есть один инструмент измерения: Google Analytics, он считает, какие страницы посещают. Что он видит, описано ниже, и его можно отключить.',
  'Аккаунт это ключ, который хранит этот браузер. Он создаётся, когда впервые появляется что сохранить. При желании можно добавить имя пользователя и пароль. Чтобы иметь аккаунт, не нужно указывать имя или почту, а пароль никогда не покидает ваше устройство.',
  'В NovaClip больше нет входа по лицу, голосу или ритму набора. Эти функции удалены, а их данные стёрты.',
  'Ничего с камеры или микрофона не отправляется, если вы сами этого не выбрали. Что-то отправляют только две вещи: проверка ИИ посылает четыре неподвижных кадра из клипа, а публикация на YouTube посылает ваше видео.',
  'Почти всё, что вы создаёте, хранится в вашем браузере, а не на сервере. Если у вас есть аккаунт, сам монтаж (склейки, тексты, эффекты) сохраняется вместе с ним.',
  'Мы никому ничего не продаём, потому что у нас нет ничего, что стоило бы продавать.'], t: [
  'Вам должно быть не меньше 13 лет. Если вам нет 18, спросите родителей, прежде чем за что-то платить.',
  'То, что вы создаёте, принадлежит вам. Мы не претендуем на ваши видео, фото и тексты.',
  'Не используйте NovaClip, чтобы вредить кому-то, травить или выдавать себя за другого, и не загружайте то, на что у вас нет прав.',
  'Библиотеки фото и видео бесплатны. Указывайте автора: есть кнопка, которая напишет строку за вас.',
  'Если здесь есть что-то ваше, чего быть не должно, напишите нам с темой copyright, и мы примем меры.',
  'ИИ может ошибаться. Это отправная точка, а не совет, и он никогда не заменит человека.',
  'Почти всё хранится в вашем браузере. Очистите данные, и всё исчезнет, кроме того, что ваш аккаунт хранит на нашем сервере.',
  'Подписки продлеваются, пока вы их не отмените. Отменить можно в любой момент, а оплаченное останется у вас до конца периода.'] },
ur: { h: 'مختصر بات', n: 'مکمل متن نیچے انگریزی میں ہے، اور فرق کی صورت میں انگریزی متن ہی معتبر ہے۔', p: [
  'NovaClip پر کوئی اشتہار نہیں، اور کوئی چیز ایک ویب سائٹ سے دوسری تک آپ کا پیچھا نہیں کرتی۔',
  'پیمائش کا صرف ایک ٹول ہے، Google Analytics، جو گنتا ہے کہ کون سے صفحات دیکھے گئے۔ وہ کیا دیکھتا ہے نیچے لکھا ہے، اور آپ اسے بند کر سکتے ہیں۔',
  'اکاؤنٹ ایک کنجی ہے جو یہ براؤزر رکھتا ہے، اور تب بنتی ہے جب پہلی بار کچھ محفوظ کرنا ہو۔ چاہیں تو یوزر نیم اور پاس ورڈ شامل کر سکتے ہیں۔ اکاؤنٹ کے لیے نام یا ای میل دینا ضروری نہیں، اور پاس ورڈ کبھی آپ کے آلے سے باہر نہیں جاتا۔',
  'NovaClip میں اب چہرے، آواز یا ٹائپنگ کے انداز سے سائن اِن نہیں ہے۔ یہ سہولتیں ہٹا دی گئی ہیں اور ان کا محفوظ ڈیٹا مٹا دیا گیا ہے۔',
  'جب تک آپ خود نہ چاہیں، کیمرے یا مائیکروفون کی کوئی چیز اپ لوڈ نہیں ہوتی۔ صرف دو چیزیں کچھ بھیجتی ہیں: AI جانچ کلپ کی چار ساکن تصویریں بھیجتی ہے، اور YouTube پر پوسٹ کرنے سے آپ کی ویڈیو جاتی ہے۔',
  'آپ جو بناتے ہیں تقریباً سب آپ کے اپنے براؤزر میں رہتا ہے، سرور پر نہیں۔ اگر آپ کا اکاؤنٹ ہے تو ایڈٹ خود (کٹ، ٹیکسٹ، ایفیکٹ) اس کے ساتھ محفوظ ہوتا ہے۔',
  'ہم کسی کو کچھ نہیں بیچتے، کیونکہ ہمارے پاس بیچنے کے لائق کچھ ہے ہی نہیں۔'], t: [
  'آپ کی عمر 13 سال یا اس سے زیادہ ہونی چاہیے۔ 18 سے کم ہیں تو کسی چیز کی ادائیگی سے پہلے والدین سے پوچھیں۔',
  'آپ جو بناتے ہیں وہ آپ کا ہے۔ ہم آپ کی ویڈیوز، تصاویر یا تحریر کی ملکیت کا دعویٰ نہیں کرتے۔',
  'NovaClip کو کسی کو نقصان پہنچانے، ہراساں کرنے یا کسی اور کا روپ دھارنے کے لیے استعمال نہ کریں، اور وہ چیز اپ لوڈ نہ کریں جس کا آپ کو حق نہیں۔',
  'تصاویر اور فوٹیج کی لائبریریاں مفت ہیں۔ بنانے والے کا نام دیں، ایک بٹن وہ سطر آپ کے لیے لکھ دیتا ہے۔',
  'اگر یہاں آپ کی کوئی ایسی چیز ہے جو نہیں ہونی چاہیے تو عنوان میں copyright لکھ کر ہمیں ای میل کریں، ہم کارروائی کریں گے۔',
  'AI غلط ہو سکتا ہے۔ یہ آغاز ہے، مشورہ نہیں، اور کبھی کسی انسان کا متبادل نہیں۔',
  'تقریباً سب کچھ آپ کے براؤزر میں رہتا ہے۔ ڈیٹا مٹائیں گے تو سب چلا جائے گا، سوائے اس کے جو آپ کا اکاؤنٹ ہمارے سرور پر رکھتا ہے۔',
  'سبسکرپشن منسوخ کرنے تک خود تجدید ہوتی رہتی ہے۔ جب چاہیں منسوخ کریں، اور ادا کی ہوئی مدت کے آخر تک سہولت آپ کی رہے گی۔'] },
de: { h: 'Die Kurzfassung', n: 'Der vollständige Text steht unten auf Englisch. Bei Unterschieden gilt die englische Fassung.', p: [
  'Auf NovaClip gibt es keine Werbung, und nichts verfolgt dich von Website zu Website.',
  'Es gibt ein einziges Messwerkzeug, Google Analytics. Es zählt, welche Seiten besucht werden. Was es sieht, steht unten, und du kannst es abschalten.',
  'Ein Konto ist ein Schlüssel, den dieser Browser aufbewahrt. Er entsteht, wenn es zum ersten Mal etwas zu speichern gibt. Du kannst einen Benutzernamen und ein Passwort hinzufügen. Für ein Konto musst du weder deinen Namen noch deine E-Mail angeben, und das Passwort verlässt nie dein Gerät.',
  'NovaClip hat keine Anmeldung per Gesicht, Stimme oder Tipprhythmus mehr. Diese Funktionen wurden entfernt und ihre Daten gelöscht.',
  'Nichts von Kamera oder Mikrofon wird hochgeladen, wenn du es nicht selbst wählst. Nur zwei Dinge senden etwas: eine KI-Prüfung sendet vier Standbilder aus einem Clip, und das Posten auf YouTube sendet dein Video.',
  'Fast alles, was du machst, liegt in deinem eigenen Browser und nicht auf einem Server. Wenn du ein Konto hast, wird der Schnitt selbst (Schnitte, Texte, Effekte) damit gespeichert.',
  'Wir verkaufen niemandem etwas, weil wir nichts haben, was sich zu verkaufen lohnt.'], t: [
  'Du musst mindestens 13 sein. Wenn du unter 18 bist, frag deine Eltern, bevor du für etwas bezahlst.',
  'Was du machst, gehört dir. Wir erheben keinen Anspruch auf deine Videos, Fotos oder Texte.',
  'Benutze NovaClip nicht, um jemanden zu verletzen, zu belästigen oder dich als jemand anderes auszugeben, und lade nichts hoch, woran du keine Rechte hast.',
  'Die Foto- und Videobibliotheken sind kostenlos. Nenne die Person, die es gemacht hat: Ein Knopf schreibt die Zeile für dich.',
  'Wenn hier etwas von dir ist, das nicht hier sein sollte, schreib uns mit copyright im Betreff, und wir kümmern uns darum.',
  'Die KI kann sich irren. Sie ist ein Ausgangspunkt, kein Rat, und nie ein Ersatz für einen Menschen.',
  'Fast alles liegt in deinem Browser. Löschst du deine Daten, ist es weg, außer dem, was dein Konto auf unserem Server speichert.',
  'Abos verlängern sich, bis du kündigst. Kündige jederzeit und behalte, wofür du bezahlt hast, bis zum Ende des Zeitraums.'] },
ja: { h: 'かんたんに言うと', n: '全文は下に英語であり、違いがある場合は英語版が優先されます。', p: [
  'NovaClip に広告はなく、サイトをまたいであなたを追跡するものもありません。',
  '計測ツールは Google Analytics の一つだけで、どのページが見られたかを数えます。何が見えるかは下に書いてあり、オフにできます。',
  'アカウントは、このブラウザが保管する鍵です。初めて保存するものができたときに作られます。希望すればユーザー名とパスワードを付けられます。アカウントを持つのに名前やメールアドレスは必要なく、パスワードが端末の外に出ることもありません。',
  '顔、声、タイピングのリズムによるログインはもうありません。機能は削除され、保存されていたデータも消去されました。',
  '自分で選ばないかぎり、カメラやマイクの内容はアップロードされません。何かを送るのは2つだけです。AIチェックはクリップの静止画を4枚送り、YouTubeへの投稿は動画を送ります。',
  '作ったもののほとんどは、サーバーではなく自分のブラウザに保存されます。アカウントがあれば、編集内容そのもの（カット、テキスト、エフェクト）はアカウントと一緒に保存されます。',
  '私たちは誰にも何も売りません。売る価値のあるものを持っていないからです。'], t: [
  '13歳以上である必要があります。18歳未満の人は、お金を払う前に保護者に相談してください。',
  '作ったものはあなたのものです。動画、写真、文章の所有権を私たちが主張することはありません。',
  '人を傷つけたり、嫌がらせをしたり、なりすましたりするために使わないでください。権利のないものもアップロードしないでください。',
  '写真と映像のライブラリは無料で使えます。作者の名前を示してください。その一行を書いてくれるボタンがあります。',
  'ここにあるべきでないあなたの作品があれば、件名に copyright と書いてメールしてください。対応します。',
  'AI は間違えることがあります。出発点であって助言ではなく、人の代わりにはなりません。',
  'ほとんどすべてがブラウザの中にあります。データを消すとなくなります。ただし、アカウントが当方のサーバーに保存したものは残ります。',
  '定期購入は解約するまで更新されます。いつでも解約でき、支払った分は期間の終わりまで使えます。'] },
tr: { h: 'Kısa hali', n: 'Tam metin aşağıda İngilizcedir ve bir fark olursa İngilizce metin geçerlidir.', p: [
  "NovaClip'te reklam yok ve hiçbir şey seni siteler arasında takip etmiyor.",
  'Tek bir ölçüm aracı var: hangi sayfaların ziyaret edildiğini sayan Google Analytics. Ne gördüğü aşağıda yazıyor ve onu kapatabilirsin.',
  'Hesap, bu tarayıcının sakladığı bir anahtardır ve kaydedilecek bir şey ilk kez olduğunda oluşturulur. İstersen kullanıcı adı ve şifre ekleyebilirsin. Hesap için adını veya e-postanı vermen gerekmez ve şifren cihazından asla çıkmaz.',
  "NovaClip'te artık yüz, ses veya yazma ritmiyle giriş yok. Bu özellikler kaldırıldı ve sakladıkları veriler silindi.",
  "Sen seçmedikçe kamera veya mikrofondan hiçbir şey yüklenmez. Yalnızca iki şey bir şey gönderir: yapay zekâ kontrolü klipten dört durağan görüntü gönderir, YouTube'da paylaşmak ise videonu gönderir.",
  'Yaptığın neredeyse her şey bir sunucuda değil, kendi tarayıcında saklanır. Hesabın varsa kurgunun kendisi (kesmeler, yazılar, efektler) onunla birlikte kaydedilir.',
  'Kimseye hiçbir şey satmıyoruz, çünkü elimizde satmaya değer bir şey yok.'], t: [
  '13 yaşında veya daha büyük olmalısın. 18 yaşından küçüksen bir şeye para ödemeden önce ebeveynine sor.',
  'Yaptığın şey senindir. Videoların, fotoğrafların veya yazıların üzerinde hak iddia etmeyiz.',
  "NovaClip'i birine zarar vermek, taciz etmek veya başkasının kimliğine bürünmek için kullanma ve hakkın olmayan şeyleri yükleme.",
  'Fotoğraf ve görüntü kitaplıkları ücretsizdir. Yapan kişiyi belirt: satırı senin için yazan bir düğme var.',
  'Burada sana ait olup olmaması gereken bir şey varsa konuya copyright yazarak bize e-posta gönder, gereğini yaparız.',
  'Yapay zekâ yanılabilir. Bir başlangıç noktasıdır, tavsiye değildir ve asla bir insanın yerini tutmaz.',
  'Neredeyse her şey tarayıcında durur. Verilerini silersen gider; hesabının sunucumuzda sakladıkları hariç.',
  'Abonelikler sen iptal edene kadar yenilenir. İstediğin zaman iptal et, ödediğin şey dönem sonuna kadar senin kalır.'] },
ko: { h: '짧게 말하면', n: '전체 내용은 아래에 영어로 있으며, 차이가 있으면 영어본이 우선합니다.', p: [
  'NovaClip에는 광고가 없고, 웹사이트 사이에서 당신을 따라다니는 것도 없습니다.',
  '측정 도구는 하나뿐입니다. Google Analytics가 어떤 페이지가 방문되는지 셉니다. 무엇을 보는지는 아래에 적혀 있고, 끌 수 있습니다.',
  '계정은 이 브라우저가 보관하는 열쇠이며, 처음 저장할 것이 생길 때 만들어집니다. 원하면 사용자 이름과 비밀번호를 추가할 수 있습니다. 계정을 갖는 데 이름이나 이메일은 필요 없으며, 비밀번호는 기기 밖으로 나가지 않습니다.',
  'NovaClip에는 더 이상 얼굴, 목소리, 타자 리듬 로그인이 없습니다. 그 기능은 제거되었고 저장된 데이터도 삭제되었습니다.',
  '직접 선택하지 않는 한 카메라나 마이크의 내용은 업로드되지 않습니다. 무언가를 보내는 것은 두 가지뿐입니다. AI 검사는 클립의 정지 화면 네 장을, YouTube 게시는 동영상을 보냅니다.',
  '만든 것의 거의 전부가 서버가 아니라 자신의 브라우저에 저장됩니다. 계정이 있으면 편집 내용 자체(컷, 텍스트, 효과)는 계정과 함께 저장됩니다.',
  '우리는 누구에게도 아무것도 팔지 않습니다. 팔 만한 것을 가지고 있지 않기 때문입니다.'], t: [
  '만 13세 이상이어야 합니다. 18세 미만이면 돈을 내기 전에 부모님께 물어보세요.',
  '만든 것은 당신의 것입니다. 우리는 당신의 영상, 사진, 글에 대한 소유권을 주장하지 않습니다.',
  'NovaClip으로 누군가를 해치거나 괴롭히거나 사칭하지 말고, 권리가 없는 것을 올리지 마세요.',
  '사진과 영상 라이브러리는 무료입니다. 만든 사람을 밝혀 주세요. 그 문장을 대신 써 주는 버튼이 있습니다.',
  '여기 있으면 안 되는 당신의 것이 있다면 제목에 copyright를 적어 이메일을 보내 주세요. 조치하겠습니다.',
  'AI는 틀릴 수 있습니다. 출발점일 뿐 조언이 아니며, 결코 사람을 대신하지 않습니다.',
  '거의 모든 것이 브라우저에 있습니다. 데이터를 지우면 사라지며, 계정이 우리 서버에 저장한 것만 남습니다.',
  '구독은 취소할 때까지 갱신됩니다. 언제든 취소할 수 있고, 결제한 것은 기간이 끝날 때까지 쓸 수 있습니다.'] },
fa: { h: 'خلاصه', n: 'متن کامل در پایین به انگلیسی است و اگر تفاوتی باشد، متن انگلیسی ملاک است.', p: [
  'در NovaClip تبلیغی نیست و هیچ چیز تو را بین سایت‌ها دنبال نمی‌کند.',
  'فقط یک ابزار سنجش هست: Google Analytics که می‌شمارد کدام صفحه‌ها دیده می‌شوند. آنچه می‌بیند پایین‌تر آمده و می‌توانی خاموشش کنی.',
  'حساب کلیدی است که این مرورگر نگه می‌دارد و اولین بار که چیزی برای ذخیره باشد ساخته می‌شود. اگر بخواهی می‌توانی نام کاربری و رمز اضافه کنی. برای داشتن حساب لازم نیست نام یا ایمیلت را بدهی و رمز هرگز از دستگاهت خارج نمی‌شود.',
  'NovaClip دیگر ورود با چهره، صدا یا ریتم تایپ ندارد. این قابلیت‌ها حذف شده‌اند و داده‌هایشان پاک شده است.',
  'تا خودت انتخاب نکنی، هیچ چیزی از دوربین یا میکروفون آپلود نمی‌شود. فقط دو چیز چیزی می‌فرستند: بررسی هوش مصنوعی چهار تصویر ثابت از کلیپ را می‌فرستد و انتشار در YouTube ویدیویت را.',
  'تقریباً هر چه می‌سازی در مرورگر خودت ذخیره می‌شود، نه روی سرور. اگر حساب داشته باشی، خود تدوین (برش‌ها، متن‌ها، افکت‌ها) همراه آن ذخیره می‌شود.',
  'ما چیزی به کسی نمی‌فروشیم، چون چیزی که ارزش فروش داشته باشد نداریم.'], t: [
  'باید 13 سال یا بیشتر داشته باشی. اگر زیر 18 سالی، پیش از پرداخت برای هر چیزی از پدر یا مادرت بپرس.',
  'آنچه می‌سازی مال خودت است. ما ادعای مالکیتی بر ویدیوها، عکس‌ها یا نوشته‌هایت نداریم.',
  'از NovaClip برای آسیب زدن، آزار دادن یا جا زدن خودت به جای دیگری استفاده نکن و چیزی را که حقش را نداری آپلود نکن.',
  'کتابخانه‌های عکس و ویدیو رایگان‌اند. نام سازنده را بیاور؛ دکمه‌ای هست که آن خط را برایت می‌نویسد.',
  'اگر چیزی اینجا مال توست و نباید باشد، با موضوع copyright به ما ایمیل بزن تا رسیدگی کنیم.',
  'هوش مصنوعی ممکن است اشتباه کند. نقطهٔ شروع است نه توصیه، و هرگز جای انسان را نمی‌گیرد.',
  'تقریباً همه چیز در مرورگر توست. اگر داده‌ها را پاک کنی از بین می‌رود، جز آنچه حسابت روی سرور ما نگه می‌دارد.',
  'اشتراک‌ها تا وقتی لغو نکنی تمدید می‌شوند. هر وقت خواستی لغو کن و آنچه پولش را داده‌ای تا پایان دوره می‌ماند.'] },
uk: { h: 'Коротко', n: 'Повний текст нижче англійською, і в разі розбіжностей діє саме він.', p: [
  'На NovaClip немає реклами, і ніщо не стежить за вами між сайтами.',
  'Є один інструмент вимірювання: Google Analytics, який рахує, які сторінки відвідують. Що він бачить, описано нижче, і його можна вимкнути.',
  'Обліковий запис це ключ, який зберігає цей браузер. Він створюється, коли вперше з’являється що зберегти. За бажання можна додати ім’я користувача й пароль. Щоб мати обліковий запис, не потрібно вказувати ім’я чи пошту, а пароль ніколи не залишає ваш пристрій.',
  'У NovaClip більше немає входу за обличчям, голосом чи ритмом набору. Ці функції видалено, а їхні дані стерто.',
  'Нічого з камери чи мікрофона не надсилається, якщо ви самі цього не вибрали. Щось надсилають лише дві речі: перевірка ШІ надсилає чотири нерухомі кадри з кліпу, а публікація на YouTube надсилає ваше відео.',
  'Майже все, що ви створюєте, зберігається у вашому браузері, а не на сервері. Якщо у вас є акаунт, сам монтаж (склейки, тексти, ефекти) зберігається разом із ним.',
  'Ми нікому нічого не продаємо, бо не маємо нічого, що варто було б продавати.'], t: [
  'Вам має бути щонайменше 13 років. Якщо вам немає 18, запитайте батьків, перш ніж за щось платити.',
  'Те, що ви створюєте, належить вам. Ми не претендуємо на ваші відео, фото чи тексти.',
  'Не використовуйте NovaClip, щоб шкодити комусь, цькувати чи видавати себе за іншого, і не завантажуйте те, на що не маєте прав.',
  'Бібліотеки фото й відео безкоштовні. Вказуйте автора: є кнопка, яка напише рядок за вас.',
  'Якщо тут є щось ваше, чого не має бути, напишіть нам із темою copyright, і ми вживемо заходів.',
  'ШІ може помилятися. Це відправна точка, а не порада, і він ніколи не замінить людину.',
  'Майже все зберігається у вашому браузері. Очистите дані, і все зникне, крім того, що ваш акаунт зберігає на нашому сервері.',
  'Підписки поновлюються, доки ви їх не скасуєте. Скасувати можна будь-коли, а оплачене залишиться до кінця періоду.'] },
it: { h: 'La versione breve', n: 'Il testo completo è qui sotto in inglese, ed è quello che vale in caso di differenze.', p: [
  "Su NovaClip non c'è pubblicità e niente ti segue da un sito all'altro.",
  "C'è un solo strumento di misura, Google Analytics, che conta quali pagine vengono visitate. Che cosa vede è spiegato sotto, e puoi disattivarlo.",
  "Un account è una chiave conservata da questo browser, creata la prima volta che c'è qualcosa da salvare. Se vuoi puoi aggiungere un nome utente e una password. Per avere un account non devi dare il tuo nome o la tua email, e la password non lascia mai il tuo dispositivo.",
  'NovaClip non ha più accesso con volto, voce o ritmo di battitura. Queste funzioni sono state tolte e i dati che conservavano cancellati.',
  "Niente della fotocamera o del microfono viene caricato se non lo scegli tu. Solo due cose inviano qualcosa: un controllo con l'IA invia quattro immagini fisse di una clip, e pubblicare su YouTube invia il tuo video.",
  'Quasi tutto quello che crei è salvato nel tuo browser, non su un server. Se hai un account, il montaggio in sé (tagli, testi, effetti) viene salvato con esso.',
  'Non vendiamo niente a nessuno, perché non abbiamo niente che valga la pena vendere.'], t: [
  'Devi avere almeno 13 anni. Se hai meno di 18 anni, chiedi a un genitore prima di pagare qualcosa.',
  'Quello che crei è tuo. Non rivendichiamo la proprietà dei tuoi video, foto o testi.',
  'Non usare NovaClip per fare del male, molestare o fingerti qualcun altro, e non caricare cose su cui non hai diritti.',
  "Le raccolte di foto e video sono gratuite. Cita chi le ha fatte: c'è un pulsante che scrive la riga per te.",
  "Se qui c'è qualcosa di tuo che non dovrebbe esserci, scrivici con copyright nell'oggetto e interverremo.",
  "L'IA può sbagliare. È un punto di partenza, non un consiglio, e non sostituisce mai una persona.",
  'Quasi tutto sta nel tuo browser. Se cancelli i dati sparisce, tranne ciò che il tuo account conserva sul nostro server.',
  'Gli abbonamenti si rinnovano finché non li disdici. Disdici quando vuoi e tieni ciò che hai pagato fino alla fine del periodo.'] },
pl: { h: 'W skrócie', n: 'Pełny tekst jest poniżej po angielsku i to on obowiązuje w razie różnic.', p: [
  'Na NovaClip nie ma reklam i nic nie śledzi cię między stronami.',
  'Jest jedno narzędzie pomiaru: Google Analytics, które liczy, jakie strony są odwiedzane. Co widzi, opisano niżej, i możesz je wyłączyć.',
  'Konto to klucz przechowywany przez tę przeglądarkę, tworzony, gdy pierwszy raz jest coś do zapisania. Możesz dodać nazwę użytkownika i hasło. Aby mieć konto, nie musisz podawać imienia ani e-maila, a hasło nigdy nie opuszcza twojego urządzenia.',
  'NovaClip nie ma już logowania twarzą, głosem ani rytmem pisania. Te funkcje usunięto, a ich dane skasowano.',
  'Nic z kamery ani mikrofonu nie jest wysyłane, jeśli sam tego nie wybierzesz. Tylko dwie rzeczy coś wysyłają: sprawdzenie przez AI wysyła cztery nieruchome kadry z klipu, a publikacja na YouTube wysyła twój film.',
  'Prawie wszystko, co tworzysz, jest zapisane w twojej przeglądarce, a nie na serwerze. Jeśli masz konto, sam montaż (cięcia, teksty, efekty) jest zapisywany razem z nim.',
  'Nikomu niczego nie sprzedajemy, bo nie mamy nic, co warto by sprzedać.'], t: [
  'Musisz mieć co najmniej 13 lat. Jeśli nie masz 18, zapytaj rodzica, zanim za coś zapłacisz.',
  'To, co tworzysz, jest twoje. Nie rościmy sobie praw do twoich filmów, zdjęć ani tekstów.',
  'Nie używaj NovaClip, by kogoś krzywdzić, nękać lub się pod kogoś podszywać, i nie wysyłaj rzeczy, do których nie masz praw.',
  'Biblioteki zdjęć i filmów są darmowe. Podaj autora: jest przycisk, który napisze to za ciebie.',
  'Jeśli jest tu coś twojego, czego być nie powinno, napisz do nas z tematem copyright, a zareagujemy.',
  'AI może się mylić. To punkt wyjścia, a nie porada, i nigdy nie zastąpi człowieka.',
  'Prawie wszystko jest w twojej przeglądarce. Wyczyścisz dane i znika, oprócz tego, co twoje konto przechowuje na naszym serwerze.',
  'Subskrypcje odnawiają się, dopóki ich nie anulujesz. Anuluj, kiedy chcesz, a to, za co zapłacono, zostaje do końca okresu.'] },
vi: { h: 'Bản tóm tắt', n: 'Toàn văn ở bên dưới bằng tiếng Anh, và nếu có khác biệt thì bản tiếng Anh được áp dụng.', p: [
  'NovaClip không có quảng cáo và không có gì theo dõi bạn giữa các trang web.',
  'Chỉ có một công cụ đo lường là Google Analytics, đếm xem trang nào được truy cập. Những gì nó thấy được ghi bên dưới, và bạn có thể tắt nó.',
  'Tài khoản là một chiếc khóa do trình duyệt này giữ, được tạo lần đầu khi có thứ cần lưu. Bạn có thể thêm tên người dùng và mật khẩu nếu muốn. Bạn không cần cho tên hay email để có tài khoản, và mật khẩu không bao giờ rời khỏi thiết bị của bạn.',
  'NovaClip không còn đăng nhập bằng khuôn mặt, giọng nói hay nhịp gõ phím. Các tính năng đó đã bị gỡ bỏ và dữ liệu chúng lưu đã được xóa.',
  'Không có gì từ máy ảnh hay micrô được tải lên trừ khi bạn chọn. Chỉ có hai việc gửi đi thứ gì đó: kiểm tra bằng AI gửi bốn hình tĩnh từ clip, và đăng lên YouTube thì gửi video của bạn.',
  'Hầu hết những gì bạn tạo được lưu trong trình duyệt của chính bạn, không phải trên máy chủ. Nếu bạn có tài khoản, chính bản dựng (cắt, chữ, hiệu ứng) được lưu cùng tài khoản đó.',
  'Chúng tôi không bán gì cho ai, vì chúng tôi không giữ thứ gì đáng để bán.'], t: [
  'Bạn phải từ 13 tuổi trở lên. Nếu dưới 18 tuổi, hãy hỏi cha mẹ trước khi trả tiền cho bất cứ thứ gì.',
  'Những gì bạn tạo là của bạn. Chúng tôi không đòi quyền sở hữu video, ảnh hay bài viết của bạn.',
  'Đừng dùng NovaClip để làm hại, quấy rối hay mạo danh ai, và đừng tải lên những thứ bạn không có quyền.',
  'Thư viện ảnh và cảnh quay được dùng miễn phí. Hãy ghi công người tạo: có một nút viết sẵn dòng đó cho bạn.',
  'Nếu ở đây có thứ của bạn mà không nên có, hãy gửi email với tiêu đề copyright và chúng tôi sẽ xử lý.',
  'AI có thể sai. Nó là điểm khởi đầu, không phải lời khuyên, và không bao giờ thay thế con người.',
  'Hầu hết mọi thứ nằm trong trình duyệt của bạn. Xóa dữ liệu là mất, trừ những gì tài khoản của bạn lưu trên máy chủ của chúng tôi.',
  'Gói đăng ký tự gia hạn cho đến khi bạn hủy. Hủy bất cứ lúc nào và vẫn dùng được phần đã trả tiền đến hết kỳ.'] }
  };
  window.NC_POLICY_SHORT = S;

  function draw() {
    if (/[?&]en=1/.test(location.search)) return;      /* asked for in English */
    var l = document.documentElement.lang || '', d = S[l.toLowerCase().split('-')[0]];
    var old = document.getElementById('ncshort');
    if (old && old.lang === l) return;
    if (old) old.remove();                 /* before looking for the first card, or it finds this one */
    var first = document.querySelector('.wrap .card');
    if (!d || !first) return;
    var card = document.createElement('div');
    card.id = 'ncshort'; card.className = 'card'; card.lang = l;
    /* nova.js swaps English phrases for others; these are already in the language. */
    card.setAttribute('translate', 'no');
    if (/^(ar|fa|ur)/.test(l)) card.dir = 'rtl';
    var h = document.createElement('h2'), ul = document.createElement('ul'), n = document.createElement('p');
    h.style.marginTop = '0'; h.textContent = d.h; ul.className = 'big'; n.className = 'updated'; n.textContent = d.n;
    (/terms/.test(location.pathname) ? d.t : d.p).forEach(function (x) { var li = document.createElement('li'); li.textContent = x; ul.appendChild(li); });
    card.appendChild(h); card.appendChild(ul); card.appendChild(n);
    first.parentNode.insertBefore(card, first);
  }
  draw();
  /* nova.js settles the language (the browser's own, for somebody who never chose) */
  try { new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] }); } catch (e) {}
})();
