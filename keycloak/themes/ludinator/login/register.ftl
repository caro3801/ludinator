<#-- Créer un compte, rewritten from the Keycloak 26.4 base register.ftl: Discord (primary) then Google (secondary), in guiOrder, then Prénom, Nom, E-mail,
     Mot de passe, Confirmation (password fields right after the e-mail, which is the username of the realm). -->
<#import "template.ftl" as layout>
<#import "user-profile-commons.ftl" as userProfileCommons>
<#import "register-commons.ftl" as registerCommons>
<@layout.registrationLayout displayMessage=messagesPerField.exists('global'); section>
    <#if section = "header">
        <#if messageHeader??>
            ${kcSanitize(msg("${messageHeader}"))?no_esc}
        <#else>
            ${msg("registerTitle")}
        </#if>
    <#elseif section = "form">
        <#if social?? && social.providers?has_content>
            <ul id="kc-social-providers" class="kc-login__providers ds-stack ds-stack--tight">
                <#list social.providers as p>
                    <li>
                        <a data-once-link id="social-${p.alias}" class="ds-button ${(p.alias == "discord")?then("ds-button--primary", "ds-button--secondary")} ds-button--block" href="${p.loginUrl}"><#if p.alias == "discord" || p.alias == "google"><@layout.icon name=p.alias/></#if><#if p.alias == "discord">${msg("doLogInWithDiscord")}<#elseif p.alias == "google">${msg("doLogInWithGoogle")}<#else>${msg("doLogInWithProvider", p.displayName!p.alias)}</#if></a>
                    </li>
                </#list>
            </ul>
            <p class="kc-login__separator">${msg("loginSeparator")}</p>
        </#if>
        <form id="kc-register-form" class="ds-stack" action="${url.registrationAction}" method="post" novalidate="novalidate">
            <@userProfileCommons.userProfileFormFields; callback, attribute>
                <#if callback = "afterField">
                    <#if passwordRequired?? && (attribute.name == 'username' || (attribute.name == 'email' && realm.registrationEmailAsUsername))>
                        <div class="ds-field">
                            <label for="password" class="ds-field__label">${msg("password")}</label>
                            <input type="password" id="password" class="ds-field__input" name="password" dir="ltr" autocomplete="new-password"
                                   aria-required="true" aria-describedby="input-error-password"<#if messagesPerField.existsError('password','password-confirm')> aria-invalid="true"</#if>/>
                            <@layout.fieldError id="input-error-password" text=messagesPerField.get('password')/>
                        </div>
                        <div class="ds-field">
                            <label for="password-confirm" class="ds-field__label">${msg("passwordConfirm")}</label>
                            <input type="password" id="password-confirm" class="ds-field__input" name="password-confirm" dir="ltr" autocomplete="new-password"
                                   aria-required="true" aria-describedby="input-error-password-confirm"<#if messagesPerField.existsError('password-confirm')> aria-invalid="true"</#if>/>
                            <@layout.fieldError id="input-error-password-confirm" text=messagesPerField.get('password-confirm')/>
                        </div>
                    </#if>
                </#if>
            </@userProfileCommons.userProfileFormFields>

            <@registerCommons.termsAcceptance/>

            <#if recaptchaRequired?? && (recaptchaVisible!false)>
                <div class="g-recaptcha" data-size="compact" data-sitekey="${recaptchaSiteKey}" data-action="${recaptchaAction}"></div>
            </#if>

            <div id="kc-form-buttons" class="ds-stack ds-stack--tight">
                <#if recaptchaRequired?? && !(recaptchaVisible!false)>
                    <script>
                        function onSubmitRecaptcha(token) {
                            document.getElementById("kc-register-form").requestSubmit();
                        }
                    </script>
                    <button class="ds-button ds-button--primary ds-button--block g-recaptcha" data-sitekey="${recaptchaSiteKey}" data-callback="onSubmitRecaptcha" data-action="${recaptchaAction}" type="submit">${msg("doRegister")}</button>
                <#else>
                    <button class="ds-button ds-button--primary ds-button--block" type="submit">${msg("doRegister")}</button>
                </#if>
            </div>

            <p class="kc-login__link"><a href="${url.loginUrl}">${msg("backToLogin")}</a></p>
        </form>
    </#if>
</@layout.registrationLayout>
